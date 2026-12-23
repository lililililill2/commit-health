import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';

import { koreanDay } from '../../common/korean-day.js';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { addDays } from '../records/records-overview.js';
import { readAvatar } from '../profile/avatar-options.js';
import { RecordsService } from '../records/records.service.js';
import {
  COINS_PER_RECORD,
  GIFT_COINS,
  RETROSPECTIVE_COINS,
  GIFTS_PER_DAY,
  STEP_TIERS,
  alreadyOwned,
  coinsForDay,
  coinsForSteps,
  designsOf,
  goalBonus,
  isCharacterItem,
  ownedItems,
  shopItem,
} from './shop-catalog.js';

const lockFor = (key: string) => createHash('sha256').update(key).digest().readBigInt64BE();
const dateOf = (day: string) => new Date(`${day}T00:00:00.000Z`);
const dayOf = (date: Date) => date.toISOString().slice(0, 10);
/**
 * Days this old are settled for good. Yesterday stays open so a phone that syncs the next morning
 * and a meal added the morning after still count; older days no longer change the coins.
 */
const SETTLE_AFTER_DAYS = 2;
const isUniqueConflict = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

@Injectable()
export class ShopService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly records: RecordsService,
  ) {}

  /**
   * The coin balance: earned from records and steps and opened friend reminders, minus what was
   * spent. Records and steps are worked out from the records, never sent by the client. Days at
   * least SETTLE_AFTER_DAYS old are added into CoinSettlement once and kept, so a backfilled
   * record, a later goal change or the overview's one-year window cannot change them; newer days
   * are worked out live with today's goal.
   */
  async wallet(userId: string, tx?: Prisma.TransactionClient) {
    if (tx) return this.walletIn(userId, tx);
    return this.prisma.client.$transaction((db) => this.walletIn(userId, db));
  }

  /** Takes the user's shop lock, so a settlement and a purchase never run at the same time. */
  private async walletIn(userId: string, db: Prisma.TransactionClient) {
    await db.$queryRaw`SELECT pg_advisory_xact_lock(${lockFor(`shop:${userId}`)}::bigint)::text`;
    const profile = await db.userProfile.findUnique({
      where: { userId },
      select: { dailyRecordTarget: true },
    });
    if (!profile) throw new ForbiddenException('프로필을 먼저 만들어 주세요.');
    const { days, from } = await this.records.overview(userId);
    const today = koreanDay(new Date()).recordDate;
    const [bought, metrics, gifts, settlement, retroRewards, designs] = await Promise.all([
      db.shopPurchase.findMany({ where: { userId }, select: { itemId: true, price: true } }),
      // Steps count over the same span as records, even before the first hand-entered record.
      db.dailyAppMetric.findMany({
        where: { userId, recordDate: { gte: dateOf(from) } },
        select: { recordDate: true, steps: true },
      }),
      db.coinGift.aggregate({
        where: { receiverId: userId, claimedAt: { not: null } },
        _sum: { coins: true },
      }),
      db.coinSettlement.findUnique({ where: { userId } }),
      db.retrospectiveReward.findMany({
        where: { userId },
        select: { recordDate: true, coins: true },
      }),
      db.roomDesign.findMany({ where: { userId }, select: { itemId: true } }),
    ]);
    // Goods no longer sold are neither owned nor paid for, so their coins come back.
    const purchases = bought.filter((row) => shopItem(row.itemId));
    const target = profile.dailyRecordTarget;
    const cutoff = addDays(today, -SETTLE_AFTER_DAYS);
    const settledThrough = settlement && dayOf(settlement.settledThrough);

    const coinsByDay = new Map<string, number>();
    const add = (day: string, coins: number) =>
      coinsByDay.set(day, (coinsByDay.get(day) ?? 0) + coins);
    for (const day of days) add(day.date, coinsForDay(day.count, target));
    for (const row of metrics) add(dayOf(row.recordDate), coinsForSteps(row.steps));

    let settled = settlement?.coins ?? 0;
    let live = 0;
    for (const [day, coins] of coinsByDay) {
      if (settledThrough && day <= settledThrough) continue;
      if (day <= cutoff) settled += coins;
      else live += coins;
    }
    if (!settledThrough || settledThrough < cutoff)
      await db.coinSettlement.upsert({
        where: { userId },
        create: { userId, settledThrough: dateOf(cutoff), coins: settled },
        update: { settledThrough: dateOf(cutoff), coins: settled },
      });

    const giftCoins = gifts._sum.coins ?? 0;
    const retroCoins = retroRewards.reduce((sum, row) => sum + row.coins, 0);
    const earned = settled + live + giftCoins + retroCoins;
    const spent = purchases.reduce((sum, row) => sum + row.price, 0);
    const todayRecords = days.find((day) => day.date === today)?.count ?? 0;
    const todaySteps = metrics.find((row) => dayOf(row.recordDate) === today)?.steps ?? 0;
    return {
      // Records deleted after a purchase could take it below zero; it shows as nothing left.
      balance: Math.max(0, earned - spent),
      earned,
      spent,
      today: {
        records: todayRecords,
        target,
        coins: todayRecords ? coinsForDay(todayRecords, target) : 0,
        bonus: todayRecords >= target,
        steps: todaySteps,
        stepCoins: coinsForSteps(todaySteps),
        retrospective: retroRewards.some((row) => dayOf(row.recordDate) === today),
      },
      rule: {
        perRecord: COINS_PER_RECORD,
        goalBonus: goalBonus(target),
        steps: STEP_TIERS,
        gift: GIFT_COINS,
        retrospective: RETROSPECTIVE_COINS,
      },
      owned: [...ownedItems(purchases.map((row) => row.itemId))],
      /** Designs now on the room, one per part. */
      equipped: designs.map((row) => row.itemId),
    };
  }

  /** Unopened reminders from friends, and how many the user can still send today. */
  async gifts(userId: string) {
    const today = dateOf(koreanDay(new Date()).recordDate);
    const [inbox, sent] = await Promise.all([
      this.prisma.client.coinGift.findMany({
        where: { receiverId: userId, claimedAt: null },
        orderBy: { createdAt: 'asc' },
        take: 20,
        select: {
          id: true,
          message: true,
          coins: true,
          createdAt: true,
          sender: { select: { profile: { select: { nickname: true } } } },
        },
      }),
      this.prisma.client.coinGift.count({ where: { senderId: userId, recordDate: today } }),
    ]);
    return {
      inbox: inbox.map((gift) => ({
        id: gift.id,
        from: gift.sender.profile?.nickname ?? '친구',
        message: gift.message,
        coins: gift.coins,
        sentAt: gift.createdAt.toISOString(),
      })),
      remainingToday: Math.max(0, GIFTS_PER_DAY - sent),
    };
  }

  /**
   * Sends a friend a one-line reminder with coins the system gives them: once a day per friend
   * and a few a day in all, so friends cannot farm coins from each other.
   */
  async sendGift(userId: string, friendshipId: string, message: string) {
    const friendship = await this.prisma.client.friendship.findFirst({
      where: {
        id: friendshipId,
        status: 'ACCEPTED',
        OR: [{ requesterId: userId }, { addresseeId: userId }],
      },
      select: { requesterId: true, addresseeId: true },
    });
    if (!friendship) throw new NotFoundException('친구를 찾을 수 없어요.');
    const receiverId =
      friendship.requesterId === userId ? friendship.addresseeId : friendship.requesterId;
    const recordDate = dateOf(koreanDay(new Date()).recordDate);
    try {
      await this.prisma.client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(${lockFor(`gift:${userId}`)}::bigint)::text`;
        const sent = await tx.coinGift.count({ where: { senderId: userId, recordDate } });
        if (sent >= GIFTS_PER_DAY)
          throw new ConflictException(`선물은 하루 ${GIFTS_PER_DAY}번까지 보낼 수 있어요.`);
        await tx.coinGift.create({
          data: { senderId: userId, receiverId, recordDate, message, coins: GIFT_COINS },
        });
      });
    } catch (error) {
      if (isUniqueConflict(error)) throw new ConflictException('오늘은 이 친구에게 이미 보냈어요.');
      throw error;
    }
    return this.gifts(userId);
  }

  /** Opens a reminder; its coins count from now on. */
  async claimGift(userId: string, id: string) {
    const { count } = await this.prisma.client.coinGift.updateMany({
      where: { id, receiverId: userId, claimedAt: null },
      data: { claimedAt: new Date() },
    });
    if (count !== 1) throw new NotFoundException('이미 받았거나 없는 선물이에요.');
    return this.wallet(userId);
  }

  async purchase(userId: string, itemId: string) {
    const item = shopItem(itemId);
    if (!item) throw new NotFoundException('없는 상품이에요.');
    // One purchase at a time per user, so two taps cannot spend the same coins twice.
    const lock = lockFor(`shop:${userId}`);
    try {
      await this.prisma.client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(${lock}::bigint)::text`;
        const wallet = await this.wallet(userId, tx);
        if (alreadyOwned(itemId, new Set(wallet.owned)))
          throw new ConflictException('이미 가진 상품이에요.');
        if (wallet.balance < item.price) throw new BadRequestException('코인이 부족해요.');
        await tx.shopPurchase.create({ data: { userId, itemId, price: item.price } });
        await this.putOn(userId, itemId, tx);
      });
    } catch (error) {
      if (isUniqueConflict(error)) throw new ConflictException('이미 가진 상품이에요.');
      throw error;
    }
    return this.wallet(userId);
  }

  /**
   * Puts an owned design (or every part of an owned set) on the room, or a head prop on the
   * character, or takes it off.
   */
  async equip(userId: string, itemId: string, on: boolean) {
    if (!shopItem(itemId)) throw new NotFoundException('없는 상품이에요.');
    return this.prisma.client.$transaction(async (tx) => {
      // The wallet takes the user's shop lock, which this then holds until it is saved.
      const wallet = await this.wallet(userId, tx);
      if (!alreadyOwned(itemId, new Set(wallet.owned)))
        throw new ForbiddenException('아직 사지 않은 상품이에요.');
      if (on) await this.putOn(userId, itemId, tx);
      else if (isCharacterItem(itemId)) await this.wear(userId, itemId, false, tx);
      else
        await tx.roomDesign.deleteMany({
          where: { userId, itemId: { in: designsOf(itemId).map((design) => design.itemId) } },
        });
      const designs = await tx.roomDesign.findMany({
        where: { userId },
        select: { itemId: true },
      });
      return { ...wallet, equipped: designs.map((row) => row.itemId) };
    });
  }

  /** Replaces whatever the parts wore before. */
  private async putOn(userId: string, itemId: string, tx: Prisma.TransactionClient) {
    if (isCharacterItem(itemId)) return this.wear(userId, itemId, true, tx);
    const designs = designsOf(itemId);
    await tx.roomDesign.deleteMany({
      where: { userId, slot: { in: designs.map((design) => design.slot) } },
    });
    await tx.roomDesign.createMany({ data: designs.map((design) => ({ userId, ...design })) });
  }

  /** Changes the character's head prop; taking one off leaves a different one in place. */
  private async wear(userId: string, itemId: string, on: boolean, tx: Prisma.TransactionClient) {
    const { avatar: saved } = await tx.userProfile.findUniqueOrThrow({
      where: { userId },
      select: { avatar: true },
    });
    const avatar = readAvatar(saved);
    if ((avatar.head === itemId) === on) return;
    await tx.userProfile.update({
      where: { userId },
      data: { avatar: { ...avatar, head: on ? itemId : 'none' } },
    });
  }
}
