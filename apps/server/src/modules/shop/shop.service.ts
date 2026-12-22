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
import { RecordsService } from '../records/records.service.js';
import {
  COINS_PER_RECORD,
  GIFT_COINS,
  GIFTS_PER_DAY,
  STEP_TIERS,
  SHOP_CATALOG,
  coinsForDay,
  coinsForSteps,
  goalBonus,
  ownedItems,
} from './shop-catalog.js';

const lockFor = (key: string) => createHash('sha256').update(key).digest().readBigInt64BE();
const dateOf = (day: string) => new Date(`${day}T00:00:00.000Z`);
const isUniqueConflict = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

@Injectable()
export class ShopService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly records: RecordsService,
  ) {}

  /**
   * The coin balance: earned from the days of records and steps (the my page's year of days) and
   * opened friend reminders, minus what was spent. Earnings are worked out each time from the
   * records, so they cannot be edited.
   */
  async wallet(userId: string, db: Prisma.TransactionClient = this.prisma.client) {
    const profile = await db.userProfile.findUnique({
      where: { userId },
      select: { dailyRecordTarget: true },
    });
    if (!profile) throw new ForbiddenException('프로필을 먼저 만들어 주세요.');
    const { days } = await this.records.overview(userId);
    const since = days.reduce((first, day) => (day.date < first ? day.date : first), days[0]?.date);
    const [purchases, metrics, gifts] = await Promise.all([
      db.shopPurchase.findMany({ where: { userId }, select: { itemId: true, price: true } }),
      since
        ? db.dailyAppMetric.findMany({
            where: { userId, recordDate: { gte: dateOf(since) } },
            select: { recordDate: true, steps: true },
          })
        : [],
      db.coinGift.aggregate({
        where: { receiverId: userId, claimedAt: { not: null } },
        _sum: { coins: true },
      }),
    ]);
    const target = profile.dailyRecordTarget;
    const today = koreanDay(new Date()).recordDate;
    const recordCoins = days.reduce((sum, day) => sum + coinsForDay(day.count, target), 0);
    const stepCoins = metrics.reduce((sum, row) => sum + coinsForSteps(row.steps), 0);
    const giftCoins = gifts._sum.coins ?? 0;
    const earned = recordCoins + stepCoins + giftCoins;
    const spent = purchases.reduce((sum, row) => sum + row.price, 0);
    const todayRecords = days.find((day) => day.date === today)?.count ?? 0;
    const todaySteps =
      metrics.find((row) => row.recordDate.toISOString().slice(0, 10) === today)?.steps ?? 0;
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
      },
      rule: {
        perRecord: COINS_PER_RECORD,
        goalBonus: goalBonus(target),
        steps: STEP_TIERS,
        gift: GIFT_COINS,
      },
      owned: [...ownedItems(purchases.map((row) => row.itemId))],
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
    const item = SHOP_CATALOG[itemId];
    if (!item) throw new NotFoundException('없는 상품이에요.');
    // One purchase at a time per user, so two taps cannot spend the same coins twice.
    const lock = lockFor(`shop:${userId}`);
    try {
      await this.prisma.client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(${lock}::bigint)::text`;
        const wallet = await this.wallet(userId, tx);
        const owned = new Set(wallet.owned);
        const gives = [itemId, ...(item.includes ?? [])];
        if (gives.every((id) => owned.has(id)))
          throw new ConflictException('이미 가진 상품이에요.');
        if (wallet.balance < item.price) throw new BadRequestException('코인이 부족해요.');
        await tx.shopPurchase.create({ data: { userId, itemId, price: item.price } });
      });
    } catch (error) {
      if (isUniqueConflict(error)) throw new ConflictException('이미 가진 상품이에요.');
      throw error;
    }
    return this.wallet(userId);
  }
}
