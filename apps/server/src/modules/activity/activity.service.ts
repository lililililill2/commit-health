import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';

import { isStretching } from '../../common/activity-kinds.js';
import { koreanDay, requireToday } from '../../common/korean-day.js';
import type { ActivityKind, ActivitySession } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ActivityClock } from './activity-clock.js';
import {
  MEDITATION_SECONDS,
  STRETCH_DIRECTION_MS,
  type CompleteArmsForwardStretchDto,
  type CompleteMeditationDto,
  type CompleteStretchDto,
  type CompleteUpperBodyStretchDto,
  type SaveConditionDto,
  type StartActivityDto,
} from './activity.dto.js';

export const ACTIVITY_TIMEOUT_MS = 15_000;
const activityKinds = {
  meditation: 'MEDITATION',
  'shoulder-cross-body': 'SHOULDER_CROSS_BODY',
  'upper-body-stretch': 'UPPER_BODY_STRETCH',
  'neck-stretch': 'NECK_STRETCH',
  'arms-forward-stretch': 'ARMS_FORWARD_STRETCH',
} as const satisfies Record<StartActivityDto['kind'], ActivityKind>;

type Completion =
  | { kind: 'shoulder-cross-body' | 'neck-stretch'; input: CompleteStretchDto }
  | { kind: 'upper-body-stretch'; input: CompleteUpperBodyStretchDto }
  | { kind: 'arms-forward-stretch'; input: CompleteArmsForwardStretchDto }
  | { kind: 'meditation'; input: CompleteMeditationDto };

/** How long each pose of a stretch was held; empty for meditation. */
function heldPoses({ kind, input }: Completion): number[] {
  switch (kind) {
    case 'meditation':
      return [];
    case 'upper-body-stretch':
      return [input.leftMs, input.rightMs, input.overheadMs];
    case 'arms-forward-stretch':
      return [input.forwardMs];
    default:
      return [input.leftMs, input.rightMs];
  }
}

function sessionView(session: ActivitySession) {
  return {
    id: session.id,
    kind: (Object.keys(activityKinds) as StartActivityDto['kind'][]).find(
      (kind) => activityKinds[kind] === session.kind,
    ),
    status: session.status.toLowerCase(),
    startedAt: session.startedAt.toISOString(),
    durationSeconds: session.durationSeconds,
  };
}

@Injectable()
export class ActivityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: ActivityClock,
  ) {}

  private expired(now: Date) {
    return {
      OR: [
        { lastSeenAt: { lte: new Date(now.getTime() - ACTIVITY_TIMEOUT_MS) } },
        { recordDate: { not: new Date(koreanDay(now).recordDate) } },
      ],
    };
  }

  async today(userId: string) {
    const now = this.clock.now(),
      day = koreanDay(now);
    await this.prisma.client.activitySession.updateMany({
      where: { userId, status: 'RUNNING', ...this.expired(now) },
      data: { status: 'FAILED', endedAt: now },
    });
    const [condition, totals, active] = await Promise.all([
      this.prisma.client.conditionRecord.findUnique({
        where: { userId_recordDate: { userId, recordDate: new Date(day.recordDate) } },
      }),
      this.prisma.client.activitySession.groupBy({
        by: ['kind'],
        where: { userId, recordDate: new Date(day.recordDate), status: 'COMPLETED' },
        _count: { _all: true },
        _sum: { durationSeconds: true },
      }),
      this.prisma.client.activitySession.findFirst({ where: { userId, status: 'RUNNING' } }),
    ]);
    const total = (matches: (kind: ActivityKind) => boolean) => {
      const rows = totals.filter((row) => matches(row.kind));
      return {
        count: rows.reduce((sum, row) => sum + row._count._all, 0),
        seconds: rows.reduce((sum, row) => sum + (row._sum.durationSeconds ?? 0), 0),
      };
    };
    return {
      ...day,
      condition: condition
        ? {
            score: condition.score,
            note: condition.note,
            updatedAt: condition.updatedAt.toISOString(),
          }
        : null,
      meditation: total((kind) => kind === 'MEDITATION'),
      stretching: total(isStretching),
      activeSession: active ? sessionView(active) : null,
    };
  }

  async saveCondition(userId: string, input: SaveConditionDto) {
    const recordDate = requireToday(
      input.recordDate,
      this.clock.now(),
      '이전 날짜의 컨디션은 수정할 수 없어요. 오늘 날짜를 확인해 주세요.',
    );
    // undefined leaves the saved note untouched (the website's score-only saves).
    const note = input.note === undefined ? undefined : input.note || null;
    await this.prisma.client.conditionRecord.upsert({
      where: { userId_recordDate: { userId, recordDate } },
      create: { userId, recordDate, score: input.score, note: note ?? null },
      update: { score: input.score, note },
    });
    return this.today(userId);
  }

  async start(userId: string, kind: StartActivityDto['kind']) {
    const now = this.clock.now(),
      day = koreanDay(now);
    const lock = createHash('sha256').update(`activity:${userId}`).digest().readBigInt64BE();
    return this.prisma.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(${lock}::bigint)::text`;
      await tx.activitySession.updateMany({
        where: { userId, status: 'RUNNING', ...this.expired(now) },
        data: { status: 'FAILED', endedAt: now },
      });
      if (await tx.activitySession.findFirst({ where: { userId, status: 'RUNNING' } }))
        throw new ConflictException(
          '이미 진행 중인 측정이 있어요. 기존 측정을 종료하거나 잠시 후 다시 시작해 주세요.',
        );
      const session = await tx.activitySession.create({
        data: {
          userId,
          recordDate: new Date(day.recordDate),
          kind: activityKinds[kind],
          startedAt: now,
          lastSeenAt: now,
        },
      });
      return sessionView(session);
    });
  }

  private async owned(userId: string, id: string) {
    const session = await this.prisma.client.activitySession.findFirst({ where: { id, userId } });
    if (!session) throw new NotFoundException();
    return session;
  }

  private async live(userId: string, id: string) {
    const session = await this.owned(userId, id),
      now = this.clock.now();
    if (
      session.status === 'RUNNING' &&
      (now.getTime() - session.lastSeenAt.getTime() >= ACTIVITY_TIMEOUT_MS ||
        session.recordDate.toISOString().slice(0, 10) !== koreanDay(now).recordDate)
    ) {
      await this.prisma.client.activitySession.updateMany({
        where: { id, userId, status: 'RUNNING' },
        data: { status: 'FAILED', endedAt: now },
      });
      throw new ConflictException('측정이 중단되었거나 날짜가 변경되어 실패 처리됐어요.');
    }
    return { session, now };
  }

  async heartbeat(userId: string, id: string) {
    const { session, now } = await this.live(userId, id);
    if (session.status !== 'RUNNING') throw new ConflictException('이미 종료된 측정이에요.');
    const changed = await this.prisma.client.activitySession.updateMany({
      where: {
        id,
        userId,
        status: 'RUNNING',
        lastSeenAt: { gt: new Date(now.getTime() - ACTIVITY_TIMEOUT_MS) },
      },
      data: { lastSeenAt: now },
    });
    if (changed.count !== 1) throw new ConflictException('이미 종료된 측정이에요.');
    return { status: 'running' };
  }

  async complete(userId: string, id: string, completion: Completion) {
    const { session, now } = await this.live(userId, id);
    if (session.kind !== activityKinds[completion.kind]) {
      throw new BadRequestException('측정 종류에 맞는 완료 요청이 필요해요.');
    }
    const heldMs = heldPoses(completion);
    if (heldMs.some((ms) => ms !== STRETCH_DIRECTION_MS)) {
      throw new BadRequestException('모든 자세를 각각 10초씩 완료해 주세요.');
    }
    if (session.status === 'COMPLETED') return this.today(userId);
    if (session.status !== 'RUNNING')
      throw new ConflictException('실패한 측정은 완료할 수 없어요.');
    const seconds = Math.floor((now.getTime() - session.startedAt.getTime()) / 1_000);
    let requiredSeconds = (heldMs.length * STRETCH_DIRECTION_MS) / 1_000;
    if (completion.kind === 'meditation') {
      const { playedSeconds } = completion.input;
      if (
        !Number.isInteger(playedSeconds) ||
        playedSeconds < MEDITATION_SECONDS ||
        playedSeconds > seconds
      ) {
        throw new BadRequestException('안내 음성을 3분 이상 재생해 주세요.');
      }
      requiredSeconds = MEDITATION_SECONDS;
    }
    if (seconds < requiredSeconds)
      throw new BadRequestException('아직 측정 시간이 충족되지 않았어요.');
    const changed = await this.prisma.client.activitySession.updateMany({
      where: {
        id,
        userId,
        status: 'RUNNING',
        lastSeenAt: { gt: new Date(now.getTime() - ACTIVITY_TIMEOUT_MS) },
      },
      data: {
        status: 'COMPLETED',
        endedAt: now,
        durationSeconds: requiredSeconds,
      },
    });
    if (changed.count !== 1 && (await this.owned(userId, id)).status !== 'COMPLETED')
      throw new ConflictException('실패한 측정은 완료할 수 없어요.');
    return this.today(userId);
  }

  async fail(userId: string, id: string) {
    await this.owned(userId, id);
    await this.prisma.client.activitySession.updateMany({
      where: { id, userId, status: 'RUNNING' },
      data: { status: 'FAILED', endedAt: this.clock.now() },
    });
    return this.today(userId);
  }
}
