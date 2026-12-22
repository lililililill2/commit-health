import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { createHash, randomInt } from 'node:crypto';

import type { DesktopDeviceIdentity } from '../../auth/auth-context.js';
import { koreanDay } from '../../common/korean-day.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ActivityService } from '../activity/activity.service.js';
import { equalToken, hashToken, randomToken } from '../auth/auth.service.js';
import type { DesktopConditionDto, DesktopPairDto } from './desktop-app.dto.js';

export const PAIRING_TTL_MS = 10 * 60_000;
// No 0/O or 1/I so a code read off the screen is typed correctly.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

/** Uppercases and drops separators; returns null when the result cannot be a pairing code. */
export function normalizePairingCode(code: string): string | null {
  const value = code.toUpperCase().replace(/[\s-]/g, '');
  return value.length === CODE_LENGTH && [...value].every((char) => ALPHABET.includes(char))
    ? value
    : null;
}

export const pkceChallenge = (verifier: string) =>
  createHash('sha256').update(verifier).digest('base64url');

@Injectable()
export class DesktopAppService {
  private readonly logger = new Logger(DesktopAppService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly activity: ActivityService,
  ) {}

  /** Replaces the user's previous code; only its hash is stored. */
  async createPairingCode(userId: string, challenge: string | undefined, now = new Date()) {
    const code = Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]);
    const value = code.join('');
    const expiresAt = new Date(now.getTime() + PAIRING_TTL_MS);
    const data = { codeHash: hashToken(value), challenge: challenge ?? null, expiresAt };
    const { client } = this.prisma;
    await client.$transaction([
      client.desktopPairingCode.deleteMany({ where: { expiresAt: { lte: now } } }),
      client.desktopPairingCode.upsert({
        where: { userId },
        create: { userId, ...data },
        update: data,
      }),
    ]);
    return { code: `${value.slice(0, 4)}-${value.slice(4)}`, expiresAt: expiresAt.toISOString() };
  }

  async pair(input: DesktopPairDto, now = new Date()) {
    const value = normalizePairingCode(input.code);
    const token = randomToken();
    const rejected = () => new BadRequestException('연결 코드가 맞지 않거나 만료됐어요.');
    if (!value) throw rejected();
    await this.prisma.client.$transaction(async (tx) => {
      const pairing = await tx.desktopPairingCode.findUnique({
        where: { codeHash: hashToken(value) },
      });
      if (!pairing || pairing.expiresAt <= now) throw rejected();
      // A code issued for the browser hand-off is bound to the widget that asked for it, and a
      // widget waiting on a hand-off accepts only such a code, so a code typed on someone else's
      // settings page cannot be slipped into its loopback callback.
      if (
        pairing.challenge
          ? !(input.verifier && equalToken(pkceChallenge(input.verifier), pairing.challenge))
          : input.verifier !== undefined
      ) {
        this.logger.warn('Desktop pairing rejected: PKCE verifier mismatch');
        throw rejected();
      }
      const used = await tx.desktopPairingCode.deleteMany({
        where: { codeHash: pairing.codeHash },
      });
      if (used.count !== 1) throw rejected();
      // One widget per account: pairing again replaces the previous widget's token.
      await tx.desktopDevice.upsert({
        where: { userId: pairing.userId },
        create: {
          userId: pairing.userId,
          tokenHash: hashToken(token),
          name: input.deviceName,
          lastSeenAt: now,
        },
        update: { tokenHash: hashToken(token), name: input.deviceName, lastSeenAt: now },
      });
    });
    return { token };
  }

  async signOut(device: DesktopDeviceIdentity) {
    await this.prisma.client.desktopDevice.deleteMany({ where: { id: device.id } });
  }

  async device(userId: string) {
    const device = await this.prisma.client.desktopDevice.findUnique({
      where: { userId },
      select: { name: true, createdAt: true, lastSeenAt: true },
    });
    return {
      device: device && {
        name: device.name,
        connectedAt: device.createdAt.toISOString(),
        lastSeenAt: device.lastSeenAt.toISOString(),
      },
    };
  }

  async disconnect(userId: string) {
    await this.prisma.client.desktopDevice.deleteMany({ where: { userId } });
  }

  async condition(device: DesktopDeviceIdentity, now = new Date()) {
    await this.touch(device, now);
    return this.view(await this.activity.today(device.userId));
  }

  async saveCondition(device: DesktopDeviceIdentity, input: DesktopConditionDto, now = new Date()) {
    await this.touch(device, now);
    const day = await this.activity.saveCondition(device.userId, {
      recordDate: koreanDay(now).recordDate,
      score: input.score,
      note: input.note,
    });
    return this.view(day);
  }

  private touch(device: DesktopDeviceIdentity, now: Date) {
    return this.prisma.client.desktopDevice.updateMany({
      where: { id: device.id },
      data: { lastSeenAt: now },
    });
  }

  private view(day: Awaited<ReturnType<ActivityService['today']>>) {
    return { recordDate: day.recordDate, dayEndsAt: day.dayEndsAt, condition: day.condition };
  }
}
