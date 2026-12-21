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
  GOAL_BONUS,
  SHOP_CATALOG,
  coinsForDay,
  ownedItems,
} from './shop-catalog.js';

@Injectable()
export class ShopService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly records: RecordsService,
  ) {}

  /**
   * The coin balance: earned from the days of records (the my page's year of days) minus what
   * was spent. Earnings are worked out from the records each time, so they cannot be edited.
   */
  async wallet(userId: string, db: Prisma.TransactionClient = this.prisma.client) {
    const profile = await db.userProfile.findUnique({
      where: { userId },
      select: { dailyRecordTarget: true },
    });
    if (!profile) throw new ForbiddenException('프로필을 먼저 만들어 주세요.');
    const [{ days }, purchases] = await Promise.all([
      this.records.overview(userId),
      db.shopPurchase.findMany({ where: { userId }, select: { itemId: true, price: true } }),
    ]);
    const target = profile.dailyRecordTarget;
    const earned = days.reduce((sum, day) => sum + coinsForDay(day.count, target), 0);
    const spent = purchases.reduce((sum, row) => sum + row.price, 0);
    const today = koreanDay(new Date()).recordDate;
    const todayRecords = days.find((day) => day.date === today)?.count ?? 0;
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
      },
      rule: { perRecord: COINS_PER_RECORD, goalBonus: GOAL_BONUS },
      owned: [...ownedItems(purchases.map((row) => row.itemId))],
    };
  }

  async purchase(userId: string, itemId: string) {
    const item = SHOP_CATALOG[itemId];
    if (!item) throw new NotFoundException('없는 상품이에요.');
    // One purchase at a time per user, so two taps cannot spend the same coins twice.
    const lock = createHash('sha256').update(`shop:${userId}`).digest().readBigInt64BE();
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
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('이미 가진 상품이에요.');
      throw error;
    }
    return this.wallet(userId);
  }
}
