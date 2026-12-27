import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals';
import type { Server } from 'node:http';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/config/configure-app.js';
import { koreanDay } from '../src/common/korean-day.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { addDays } from '../src/modules/records/records-overview.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const origin = 'http://localhost:3000';
const sessionToken = 'a'.repeat(43);
const me = '11111111-1111-4111-8111-111111111111';
const today = koreanDay(new Date()).recordDate;
const yesterday = addDays(today, -1);

type Fn = (args: unknown) => Promise<unknown>;
const many = () => ({ findMany: jest.fn<Fn>() });
const db = {
  userProfile: { findUnique: jest.fn<Fn>() },
  retrospective: { findUnique: jest.fn<Fn>(), createMany: jest.fn<Fn>() },
  retrospectiveReward: { createMany: jest.fn<Fn>() },
  user: { findUnique: jest.fn<Fn>() },
  sleepRecord: many(),
  conditionRecord: many(),
  caffeineRecord: many(),
  caffeineFreeDay: many(),
  mealRecord: many(),
  activitySession: many(),
  dailyAppMetric: many(),
};
const config = new ConfigService<Record<string, unknown>>({
  NODE_ENV: 'test',
  CORS_ORIGIN: origin,
  FRONTEND_URL: origin,
});
const aiAnswer = (lines: string[]) =>
  Promise.resolve(
    new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ lines }) }] } }],
      }),
    ),
  );

describe('Retrospectives', () => {
  let app: INestApplication<Server>;
  const get = (period: string) =>
    request(app.getHttpServer())
      .get(`/api/retrospectives/${period}`)
      .set('Cookie', `commit_health_session=${sessionToken}`)
      .set('Origin', origin);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(config)
      .overrideProvider(PrismaService)
      .useValue({ client: db })
      .overrideProvider(AuthService)
      .useValue({
        resolveSession: (token?: string) =>
          token === sessionToken ? { user: { id: me }, csrfToken: 'b'.repeat(43) } : null,
      })
      .compile();
    app = moduleRef.createNestApplication<INestApplication<Server>>();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    config.set('GEMINI_API_KEY', undefined);
    db.userProfile.findUnique.mockResolvedValue({
      nickname: '건강이',
      sleepGoalMinutes: 420,
      caffeineLimitMg: 200,
      stretchingPerWeek: 3,
      meditationPerWeek: 2,
      stepsGoal: 6000,
    });
    db.retrospective.findUnique.mockResolvedValue(null);
    db.retrospective.createMany.mockResolvedValue({ count: 1 });
    db.retrospectiveReward.createMany.mockResolvedValue({ count: 1 });
    db.user.findUnique.mockResolvedValue({ createdAt: new Date('2026-01-01T00:00:00Z') });
    for (const table of [
      db.sleepRecord,
      db.conditionRecord,
      db.caffeineRecord,
      db.caffeineFreeDay,
      db.mealRecord,
      db.activitySession,
      db.dailyAppMetric,
    ])
      table.findMany.mockResolvedValue([]);
    db.sleepRecord.findMany.mockResolvedValue([
      { recordDate: new Date(yesterday), durationMinutes: 450 },
    ]);
    db.caffeineRecord.findMany.mockResolvedValue([
      {
        recordDate: new Date(yesterday),
        caffeineMg: new Prisma.Decimal(250),
      },
    ]);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });
  afterAll(() => app?.close());

  it('needs a session and a known period', async () => {
    await request(app.getHttpServer()).get('/api/retrospectives/day').expect(401);
    await get('year').expect(400);
  });

  it("looks back over yesterday from the user's own records, in plain lines without AI", async () => {
    const { body } = (await get('day').expect(200)) as {
      body: { period: string; from: string; to: string; lines: string[] };
    };
    expect(body).toMatchObject({ period: 'day', from: yesterday, to: yesterday });
    expect(body.lines).toEqual([
      '어제는 기록이 많이 없어서, 남겨 주신 것만 돌아볼게요.',
      '7시간 30분 잤어요. 목표 7시간을 채웠어요.',
      '카페인이 기준 200mg을 넘었어요.',
      '오늘 컨디션, 식사 기록도 남겨 주면 다음엔 더 많이 들려 드릴게요!',
    ]);
    expect(db.sleepRecord.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ userId: me }) }),
    );
    expect(db.retrospective.createMany).not.toHaveBeenCalled();
    // The day's own numbers come along for the room's chart.
    expect(body).toMatchObject({
      chart: {
        days: [
          {
            date: yesterday,
            sleepMinutes: 450,
            caffeineMg: 250,
            nextSleepMinutes: null,
          },
        ],
        goals: { sleepMinutes: 420, caffeineMg: 200, steps: 6000 },
        usual: { sleepMinutes: null, condition: null },
      },
    });
  });

  it('tells the calories of the day, snacks included, instead of the number of meals', async () => {
    const recordDate = new Date(yesterday);
    db.mealRecord.findMany.mockResolvedValue([
      { recordDate, kind: 'LUNCH', items: [{ energyKcal: 700 }, { energyKcal: null }] },
      { recordDate, kind: 'SNACK', items: [{ energyKcal: 250.4 }] },
    ]);
    const { body } = (await get('day').expect(200)) as { body: { lines: string[] } };
    expect(body.lines.join(' ')).toContain('식사는 약 950kcal 먹었어요.');
    expect(body).toMatchObject({ chart: { days: [{ meals: 1, mealKcal: 950.4 }] } });
  });

  it('counts every guided stretch as stretching', async () => {
    db.activitySession.findMany.mockImplementation((args) => {
      const { kind } = (args as { where: { kind: { in?: string[]; not?: string } } }).where;
      const row = { recordDate: new Date(yesterday), kind: 'NECK_STRETCH' };
      const kept = kind.in ? kind.in.includes(row.kind) : kind.not !== row.kind;
      return Promise.resolve(kept ? [row] : []);
    });
    const { body } = (await get('day').expect(200)) as { body: { lines: string[] } };
    expect(body.lines.join(' ')).toContain('스트레칭도 했어요.');
  });

  it('keeps AI-worded lines once and reads them back without another call', async () => {
    config.set('GEMINI_API_KEY', 'test-key');
    const lines = [
      '어제는 기록이 많이 없었네요. 남겨 주신 것만 볼게요!',
      '7시간 30분이나 잤네요. 목표 7시간을 채웠어요!',
      '카페인이 기준 200mg을 살짝 넘었네요. 괜찮아요.',
      '컨디션이랑 식사 기록도 남겨 주면 다음엔 더 많이 들려 드릴게요!',
    ];
    const network = jest.spyOn(globalThis, 'fetch').mockImplementation(() => aiAnswer(lines));
    const { body } = (await get('day').expect(200)) as { body: { lines: string[] } };
    expect(body.lines).toEqual(lines);
    expect(network).toHaveBeenCalledTimes(1);
    // A little thinking, so the lines follow on from each other.
    const sent = JSON.parse(network.mock.calls[0][1]?.body as string) as {
      generationConfig: { thinkingConfig: { thinkingLevel: string } };
    };
    expect(sent.generationConfig.thinkingConfig.thinkingLevel).toBe('low');
    expect(db.retrospective.createMany).toHaveBeenCalledWith({
      data: [{ userId: me, period: 'day', endDate: new Date(yesterday), lines }],
      skipDuplicates: true,
    });

    db.retrospective.findUnique.mockResolvedValue({ lines });
    await get('day').expect(200);
    expect(network).toHaveBeenCalledTimes(1);
  });

  it('asks for more records instead of looking back when too few days have any', async () => {
    config.set('GEMINI_API_KEY', 'test-key');
    const network = jest.spyOn(globalThis, 'fetch');
    const { body } = (await get('week').expect(200)) as { body: { lines: string[] } };
    expect(body.lines[0]).toBe('지난 일주일 동안 1일 기록해 주셨네요. 고마워요!');
    expect(network).not.toHaveBeenCalled();
    expect(db.retrospective.createMany).not.toHaveBeenCalled();
  });

  it('gives coins once a day for a full look back, and none for a too-short one', async () => {
    const reward = (period: string, csrf = true) => {
      const req = request(app.getHttpServer())
        .post(`/api/retrospectives/${period}/reward`)
        .set('Cookie', `commit_health_session=${sessionToken}`)
        .set('Origin', origin);
      return csrf ? req.set('X-CSRF-Token', 'b'.repeat(43)) : req;
    };
    await reward('day', false).expect(403);
    const { body } = (await reward('day').expect(200)) as { body: unknown };
    expect(body).toEqual({ rewarded: true, coins: 10 });
    expect(db.retrospectiveReward.createMany).toHaveBeenCalledWith({
      data: [{ userId: me, recordDate: new Date(today), coins: 10 }],
      skipDuplicates: true,
    });

    db.retrospectiveReward.createMany.mockResolvedValue({ count: 0 });
    expect((await reward('day').expect(200)).body).toEqual({ rewarded: false, coins: 0 });

    db.retrospectiveReward.createMany.mockClear();
    // One night in a week is too little for a look back, so no coins.
    expect((await reward('week').expect(200)).body).toEqual({ rewarded: false, coins: 0 });
    expect(db.retrospectiveReward.createMany).not.toHaveBeenCalled();
  });

  it('tells which periods are open yet and how many recorded days each has', async () => {
    const status = () =>
      request(app.getHttpServer())
        .get('/api/retrospectives')
        .set('Cookie', `commit_health_session=${sessionToken}`)
        .set('Origin', origin);
    const { body } = (await status().expect(200)) as { body: unknown };
    // Only yesterday has records: the day opens, the week waits for more days.
    expect(body).toEqual({
      firstDay: false,
      periods: [
        { period: 'day', open: true, recorded: 1, need: 1 },
        { period: 'week', open: false, recorded: 1, need: 4 },
      ],
    });

    db.user.findUnique.mockResolvedValue({ createdAt: new Date() });
    db.sleepRecord.findMany.mockResolvedValue([]);
    db.caffeineRecord.findMany.mockResolvedValue([]);
    expect((await status().expect(200)).body).toMatchObject({
      firstDay: true,
      periods: [{ period: 'day', open: false, recorded: 0, need: 1 }, {}],
    });
  });

  it('falls back to plain lines when the AI skips a line or fails', async () => {
    config.set('GEMINI_API_KEY', 'test-key');
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementationOnce(() => aiAnswer(['어제요', '9시간 잤어요']))
      .mockImplementationOnce(() => Promise.reject(new Error('network down')));
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { body } = (await get('day').expect(200)) as { body: { lines: string[] } };
      expect(body.lines[0]).toBe('어제는 기록이 많이 없어서, 남겨 주신 것만 돌아볼게요.');
    }
    expect(db.retrospective.createMany).not.toHaveBeenCalled();
  });
});
