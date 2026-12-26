import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { ACTIVE_USER } from '../../common/account-deletion.js';
import { RECORDED_ACTIVITY_FILTER, isStretching } from '../../common/activity-kinds.js';
import { koreanDay } from '../../common/korean-day.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { Avatar } from '../profile/avatar-options.js';
import { addDays, mondayOf } from '../records/records-overview.js';
import { RecordsService } from '../records/records.service.js';

/** Friends plus requests the user sent; received requests do not count. */
export const MAX_FRIENDS = 50;

/** One key per pair of users, whoever asked first. */
export const pairKeyOf = (a: string, b: string) => [a, b].sort().join(':');

const party = (userId: string) => ({ OR: [{ requesterId: userId }, { addresseeId: userId }] });
/** Hides a friend or request while the other user's account waits to be deleted. */
const visible = { requester: ACTIVE_USER, addressee: ACTIVE_USER } as const;
const publicProfile = {
  profile: { select: { nickname: true, avatar: true, dailyRecordTarget: true } },
} as const;

/** The six hand-entered records, named as the room objects are; steps come from the phone. */
export const DAILY_RECORDS = [
  'sleep',
  'caffeine',
  'condition',
  'meal',
  'stretch',
  'meditate',
] as const;
export type DailyRecord = (typeof DAILY_RECORDS)[number];

/** Weeks of the friend's heatmap, ending with this week. */
export const FRIEND_HEATMAP_WEEKS = 12;

/** Done or not per room object; steps count once the phone sent any steps today. */
const doneFlags = (records: Set<DailyRecord> | undefined, steps: boolean) => ({
  ...(Object.fromEntries(DAILY_RECORDS.map((key) => [key, records?.has(key) ?? false])) as Record<
    DailyRecord,
    boolean
  >),
  steps,
});

@Injectable()
export class FriendsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly records: RecordsService,
  ) {}

  /** Friends with whether each recorded anything today, and pending requests both ways. */
  async list(userId: string) {
    const rows = await this.prisma.client.friendship.findMany({
      where: { ...party(userId), ...visible },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        requesterId: true,
        addresseeId: true,
        createdAt: true,
        updatedAt: true,
        requester: { select: publicProfile },
        addressee: { select: publicProfile },
      },
    });
    const entries = rows.flatMap((row) => {
      const sent = row.requesterId === userId;
      const other = sent ? row.addressee : row.requester;
      if (!other.profile) return [];
      return [
        {
          row,
          sent,
          otherId: sent ? row.addresseeId : row.requesterId,
          nickname: other.profile.nickname,
          avatar: other.profile.avatar as Avatar,
          dailyRecordTarget: other.profile.dailyRecordTarget,
        },
      ];
    });
    const accepted = entries.filter(({ row }) => row.status === 'ACCEPTED');
    const ids = accepted.map(({ otherId }) => otherId);
    const [done, steps, gifted] = await Promise.all([
      this.todayRecords(ids),
      this.stepsToday(ids),
      this.giftedToday(userId, ids),
    ]);

    return {
      friends: accepted
        .map(({ row, otherId, nickname, avatar, dailyRecordTarget }) => ({
          id: row.id,
          nickname,
          avatar,
          doneToday: done.get(otherId)?.size ?? 0,
          dailyRecordTarget,
          done: doneFlags(done.get(otherId), steps.has(otherId)),
          giftedToday: gifted.has(otherId),
          since: row.updatedAt.toISOString(),
        }))
        .sort((a, b) => a.nickname.localeCompare(b.nickname, 'ko')),
      received: entries
        .filter(({ row, sent }) => row.status === 'PENDING' && !sent)
        .map(({ row, nickname, avatar }) => ({
          id: row.id,
          nickname,
          avatar,
          requestedAt: row.createdAt.toISOString(),
        })),
      sent: entries
        .filter(({ row, sent }) => row.status === 'PENDING' && sent)
        .map(({ row, nickname }) => ({
          id: row.id,
          nickname,
          requestedAt: row.createdAt.toISOString(),
        })),
    };
  }

  /** Sends a request by exact nickname, or accepts theirs if they already asked. */
  async request(userId: string, nickname: string) {
    const db = this.prisma.client;
    const me = await db.userProfile.findUnique({ where: { userId }, select: { userId: true } });
    if (!me) throw new ForbiddenException('먼저 프로필을 만들어 주세요.');
    const target = await db.userProfile.findUnique({
      where: { nickname },
      select: { userId: true, user: { select: { deletionRequestedAt: true } } },
    });
    // A user who asked to delete the account cannot be found until they come back.
    if (!target || target.user?.deletionRequestedAt)
      throw new NotFoundException('그 이름의 사용자를 찾지 못했어요.');
    if (target.userId === userId) throw new BadRequestException('내 이름은 추가할 수 없어요.');

    const pairKey = pairKeyOf(userId, target.userId);
    const existing = await db.friendship.findUnique({ where: { pairKey } });
    if (existing?.status === 'ACCEPTED') throw new ConflictException('이미 친구예요.');
    if (existing?.requesterId === userId) throw new ConflictException('이미 요청을 보냈어요.');
    if (existing) {
      await this.ensureRoom(userId);
      await db.friendship.updateMany({
        where: { id: existing.id, addresseeId: userId, status: 'PENDING' },
        data: { status: 'ACCEPTED' },
      });
      return { id: existing.id, status: 'ACCEPTED' as const };
    }

    await this.ensureRoom(userId);
    try {
      const created = await db.friendship.create({
        data: { requesterId: userId, addresseeId: target.userId, pairKey },
        select: { id: true },
      });
      return { id: created.id, status: 'PENDING' as const };
    } catch (error) {
      // The other user asked at the same moment; the pair already has a row.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('이미 요청이 있어요. 목록을 새로고침해 주세요.');
      throw error;
    }
  }

  /** A friend's room: their character and which records are done today, never the values. */
  async room(userId: string, id: string) {
    const db = this.prisma.client;
    const friendship = await db.friendship.findFirst({
      where: { id, status: 'ACCEPTED', ...party(userId), ...visible },
      select: { requesterId: true, addresseeId: true },
    });
    if (!friendship) throw new NotFoundException('친구를 찾지 못했어요.');
    const friendId =
      friendship.requesterId === userId ? friendship.addresseeId : friendship.requesterId;
    const [profile, done, steps, overview, designs] = await Promise.all([
      db.userProfile.findUnique({
        where: { userId: friendId },
        select: { nickname: true, avatar: true, dailyRecordTarget: true },
      }),
      this.todayRecords([friendId]),
      this.stepsToday([friendId]),
      this.records.overview(friendId),
      db.roomDesign.findMany({ where: { userId: friendId }, select: { itemId: true } }),
    ]);
    if (!profile) throw new NotFoundException('친구를 찾지 못했어요.');
    const from = addDays(mondayOf(overview.today), -7 * (FRIEND_HEATMAP_WEEKS - 1));
    return {
      nickname: profile.nickname,
      avatar: profile.avatar as Avatar,
      dailyRecordTarget: profile.dailyRecordTarget,
      doneToday: done.get(friendId)?.size ?? 0,
      done: doneFlags(done.get(friendId), steps.has(friendId)),
      /** Shop designs the friend put on the room. */
      designs: designs.map((row) => row.itemId),
      // Only how many records each day, never the summaries the overview also computes.
      heatmap: {
        from,
        today: overview.today,
        days: overview.days.filter(({ date }) => date >= from),
      },
    };
  }

  /** Only the person who received the request can accept it. */
  async accept(userId: string, id: string) {
    await this.ensureRoom(userId);
    const { count } = await this.prisma.client.friendship.updateMany({
      where: { id, addresseeId: userId, status: 'PENDING' },
      data: { status: 'ACCEPTED' },
    });
    if (!count) throw new NotFoundException('요청을 찾지 못했어요.');
    return { id, status: 'ACCEPTED' as const };
  }

  async remove(userId: string, id: string) {
    const { count } = await this.prisma.client.friendship.deleteMany({
      where: { id, ...party(userId) },
    });
    if (!count) throw new NotFoundException('친구나 요청을 찾지 못했어요.');
  }

  /** Friends plus sent requests stay within MAX_FRIENDS, whether by sending or accepting. */
  private async ensureRoom(userId: string) {
    const used = await this.prisma.client.friendship.count({
      where: { OR: [{ requesterId: userId }, { addresseeId: userId, status: 'ACCEPTED' }] },
    });
    if (used >= MAX_FRIENDS)
      throw new ConflictException(`친구와 보낸 요청은 ${MAX_FRIENDS}명까지예요.`);
  }

  private today() {
    return new Date(koreanDay(new Date()).recordDate);
  }

  /** Friends the user already sent today's reminder to. */
  private async giftedToday(userId: string, friendIds: string[]) {
    if (!friendIds.length) return new Set<string>();
    const rows = await this.prisma.client.coinGift.findMany({
      where: { senderId: userId, receiverId: { in: friendIds }, recordDate: this.today() },
      select: { receiverId: true },
    });
    return new Set(rows.map(({ receiverId }) => receiverId));
  }

  /** Users whose phone sent a step count today. */
  private async stepsToday(userIds: string[]) {
    if (!userIds.length) return new Set<string>();
    const rows = await this.prisma.client.dailyAppMetric.findMany({
      where: { userId: { in: userIds }, recordDate: this.today(), steps: { not: null } },
      select: { userId: true },
    });
    return new Set(rows.map(({ userId }) => userId));
  }

  /** Which of the six records each user saved today, by the same rules as the record heatmap. */
  private async todayRecords(userIds: string[]) {
    const done = new Map<string, Set<DailyRecord>>();
    if (!userIds.length) return done;
    const where = { userId: { in: userIds }, recordDate: this.today() };
    const byUser = { select: { userId: true }, distinct: ['userId' as const] };
    const db = this.prisma.client;
    const [sleep, condition, caffeine, caffeineFree, sessions, meals] = await Promise.all([
      db.sleepRecord.findMany({ where, ...byUser }),
      db.conditionRecord.findMany({ where, ...byUser }),
      db.caffeineRecord.findMany({ where, ...byUser }),
      db.caffeineFreeDay.findMany({ where, ...byUser }),
      db.activitySession.findMany({
        where: {
          ...where,
          status: 'COMPLETED',
          kind: RECORDED_ACTIVITY_FILTER,
        },
        select: { userId: true, kind: true },
      }),
      db.mealRecord.findMany({
        where: { ...where, kind: { not: 'SNACK' } },
        select: { userId: true, items: true },
      }),
    ]);
    const mark = (rows: { userId: string }[], record: DailyRecord) => {
      for (const { userId } of rows) {
        const set = done.get(userId) ?? new Set<DailyRecord>();
        set.add(record);
        done.set(userId, set);
      }
    };
    mark(sleep, 'sleep');
    mark(condition, 'condition');
    // A caffeine-free day counts as a caffeine record.
    mark([...caffeine, ...caffeineFree], 'caffeine');
    // A main meal counts once it has food in it, as in the room.
    mark(
      meals.filter(({ items }) => Array.isArray(items) && items.length > 0),
      'meal',
    );
    mark(
      sessions.filter(({ kind }) => isStretching(kind)),
      'stretch',
    );
    mark(
      sessions.filter(({ kind }) => kind === 'MEDITATION'),
      'meditate',
    );
    return done;
  }
}
