import { BadRequestException, Injectable, Logger } from '@nestjs/common';

import type { AppDeviceIdentity } from '../../auth/auth-context.js';
import { signInUser } from '../../common/account-deletion.js';
import { koreanDay } from '../../common/korean-day.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { GoogleOidcService } from '../auth/google-oidc.service.js';
import { hashToken, randomToken } from '../auth/auth.service.js';
import { RecordsService } from '../records/records.service.js';
import { MAX_SYNC_DAYS, type AppSignInDto, type SyncMetricsDto } from './mobile-app.dto.js';

export const NONCE_TTL_MS = 10 * 60_000;
const DAY_MS = 86_400_000;
const isoDay = (date: Date) => date.toISOString().slice(0, 10);

@Injectable()
export class MobileAppService {
  private readonly logger = new Logger(MobileAppService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly google: GoogleOidcService,
    private readonly records: RecordsService,
  ) {}

  async createNonce(now = new Date()) {
    const nonce = randomToken();
    const { client } = this.prisma;
    await client.$transaction([
      client.appSignInNonce.deleteMany({ where: { expiresAt: { lte: now } } }),
      client.appSignInNonce.create({
        data: { nonceHash: hashToken(nonce), expiresAt: new Date(now.getTime() + NONCE_TTL_MS) },
      }),
    ]);
    return { nonce };
  }

  async signIn(input: AppSignInDto, now = new Date()) {
    const googleSub = await this.google.verifyIdToken(input.idToken, input.nonce);
    const token = randomToken();
    const today = new Date(koreanDay(now).recordDate);
    const device = await this.prisma.client.$transaction(async (tx) => {
      const used = await tx.appSignInNonce.deleteMany({
        where: { nonceHash: hashToken(input.nonce), expiresAt: { gt: now } },
      });
      if (used.count !== 1) {
        this.logger.warn('App sign-in rejected: nonce unknown, used or expired');
        throw new BadRequestException('로그인을 다시 시도해 주세요.');
      }
      // Signing in on the phone also brings back an account waiting to be deleted.
      const user = await signInUser(tx, googleSub, now);
      // Signing in again replaces the old phone's token but keeps the original connection day.
      return tx.appDevice.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          tokenHash: hashToken(token),
          name: input.deviceName,
          connectedOn: today,
          lastSeenAt: now,
        },
        update: { tokenHash: hashToken(token), name: input.deviceName, lastSeenAt: now },
        select: { connectedOn: true },
      });
    });
    return { token, connectedOn: isoDay(device.connectedOn) };
  }

  async signOut(device: AppDeviceIdentity) {
    await this.prisma.client.appDevice.deleteMany({ where: { id: device.id } });
  }

  async sync(device: AppDeviceIdentity, input: SyncMetricsDto, now = new Date()) {
    const today = koreanDay(now).recordDate;
    const oldest = isoDay(new Date(Date.parse(today) - (MAX_SYNC_DAYS - 1) * DAY_MS));
    const dates = new Set<string>();
    for (const { recordDate } of input.days) {
      const date = new Date(recordDate);
      if (
        Number.isNaN(date.getTime()) ||
        isoDay(date) !== recordDate ||
        dates.has(recordDate) ||
        recordDate > today ||
        recordDate < oldest ||
        recordDate < device.connectedOn
      )
        throw new BadRequestException('동기화할 수 없는 날짜예요.');
      dates.add(recordDate);
    }
    const { client } = this.prisma;
    await client.$transaction([
      ...input.days.map(({ recordDate, steps, distanceMeters }) => {
        const userId_recordDate = { userId: device.userId, recordDate: new Date(recordDate) };
        return client.dailyAppMetric.upsert({
          where: { userId_recordDate },
          create: { ...userId_recordDate, steps, distanceMeters },
          update: { steps, distanceMeters },
        });
      }),
      client.appDevice.updateMany({ where: { id: device.id }, data: { lastSeenAt: now } }),
    ]);
  }

  async device(userId: string) {
    const device = await this.prisma.client.appDevice.findUnique({
      where: { userId },
      select: { name: true, connectedOn: true, lastSeenAt: true },
    });
    return {
      device: device && {
        name: device.name,
        connectedOn: isoDay(device.connectedOn),
        lastSeenAt: device.lastSeenAt.toISOString(),
      },
    };
  }

  async disconnect(userId: string) {
    await this.prisma.client.appDevice.deleteMany({ where: { userId } });
  }

  /** Everything the phone's today and records tabs show; records are entered on the web. */
  async home(userId: string) {
    const [profile, overview, today] = await Promise.all([
      this.prisma.client.userProfile.findUnique({
        where: { userId },
        select: {
          nickname: true,
          avatar: true,
          dailyRecordTarget: true,
          sleepGoalMinutes: true,
          caffeineLimitMg: true,
          stepsGoal: true,
        },
      }),
      this.records.overview(userId),
      this.records.today(userId),
    ]);
    return {
      profile: profile && {
        nickname: profile.nickname,
        avatar: profile.avatar,
        goals: {
          dailyRecordTarget: profile.dailyRecordTarget,
          sleepGoalMinutes: profile.sleepGoalMinutes,
          caffeineLimitMg: profile.caffeineLimitMg,
          stepsGoal: profile.stepsGoal,
        },
      },
      ...overview,
      records: today,
    };
  }

  async todayMetrics(userId: string, now = new Date()) {
    const day = koreanDay(now);
    const metric = await this.prisma.client.dailyAppMetric.findUnique({
      where: { userId_recordDate: { userId, recordDate: new Date(day.recordDate) } },
      select: { steps: true, distanceMeters: true, updatedAt: true },
    });
    return {
      ...day,
      steps: metric?.steps ?? null,
      distanceMeters: metric?.distanceMeters ?? null,
      syncedAt: metric?.updatedAt.toISOString() ?? null,
    };
  }
}
