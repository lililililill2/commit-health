import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Server } from 'node:http';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';
import { koreanDay } from '../src/common/korean-day.js';
import { configureApp } from '../src/config/configure-app.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { addDays } from '../src/modules/records/records-overview.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const origin = 'http://localhost:3000';
const sessionToken = 'a'.repeat(43);
const userId = 'session-user';

type Fn = (args: unknown) => Promise<unknown[]>;
const table = () => ({ findMany: jest.fn<Fn>().mockResolvedValue([]) });
const db = {
  sleepRecord: table(),
  caffeineRecord: table(),
  caffeineFreeDay: table(),
  mealRecord: table(),
  conditionRecord: table(),
  activitySession: table(),
  dailyAppMetric: table(),
};

describe('Records overview', () => {
  let app: INestApplication<Server>;
  const today = koreanDay(new Date()).recordDate;
  const day = (offset: number) => new Date(addDays(today, offset));
  const overview = () =>
    request(app.getHttpServer())
      .get('/api/records/overview')
      .set('Cookie', `commit_health_session=${sessionToken}`)
      .set('Origin', origin);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService({ NODE_ENV: 'test', CORS_ORIGIN: origin, FRONTEND_URL: origin }))
      .overrideProvider(PrismaService)
      .useValue({ client: db })
      .overrideProvider(AuthService)
      .useValue({
        resolveSession: (token?: string) =>
          token === sessionToken ? { user: { id: userId }, csrfToken: 'b'.repeat(43) } : null,
      })
      .compile();
    app = moduleRef.createNestApplication<INestApplication<Server>>();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    for (const model of Object.values(db)) model.findMany.mockResolvedValue([]);
  });
  afterAll(() => app?.close());

  const daily = (kind: string) =>
    request(app.getHttpServer())
      .get(`/api/records/daily/${kind}`)
      .set('Cookie', `commit_health_session=${sessionToken}`)
      .set('Origin', origin);

  it('lists one value per day for a graph, from the 1st of last month', async () => {
    db.activitySession.findMany.mockResolvedValue([
      { recordDate: day(0), durationSeconds: 300 },
      { recordDate: day(0), durationSeconds: 330 },
      { recordDate: day(-1), durationSeconds: 600 },
    ]);
    const { body } = (await daily('meditation').expect(200)) as {
      body: { from: string; days: unknown[] };
    };
    expect(body.from).toMatch(/^\d{4}-\d{2}-01$/);
    expect(body.days).toEqual([
      { date: addDays(today, -1), value: 10, count: 1 },
      { date: today, value: 11, count: 2 },
    ]);
    expect(db.activitySession.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId, kind: 'MEDITATION', status: 'COMPLETED' }),
      }),
    );
  });

  it('counts caffeine-free days as 0mg and rejects unknown records', async () => {
    db.caffeineFreeDay.findMany.mockResolvedValue([{ recordDate: day(-1) }]);
    db.caffeineRecord.findMany.mockResolvedValue([
      { recordDate: day(0), caffeineMg: new Prisma.Decimal(62.5) },
    ]);
    const { body } = (await daily('caffeine').expect(200)) as { body: { days: unknown[] } };
    expect(body.days).toEqual([
      { date: addDays(today, -1), value: 0 },
      { date: today, value: 63 },
    ]);
    await daily('weight').expect(400);
    await request(app.getHttpServer()).get('/api/records/daily/sleep').expect(401);
  });

  it('adds up meal calories per day, counting a school lunch once', async () => {
    db.mealRecord.findMany.mockResolvedValue([
      { recordDate: day(0), items: [{ energyKcal: 450.5 }, { energyKcal: 200 }, {}] },
      { recordDate: day(0), items: [{ schoolMealKcal: 800 }, { schoolMealKcal: 800 }] },
      // Nothing known about this day's food, so it is not a 0kcal day.
      { recordDate: day(-1), items: [{ name: '밥' }, { energyKcal: null }] },
    ]);
    const { body } = (await daily('meal').expect(200)) as { body: { days: unknown[] } };
    expect(body.days).toEqual([{ date: today, value: 1451 }]);
  });

  it('requires a session', async () => {
    await request(app.getHttpServer()).get('/api/records/overview').expect(401);
    expect(db.sleepRecord.findMany).not.toHaveBeenCalled();
  });

  it('reads only the session user records', async () => {
    await overview().expect(200);
    for (const model of Object.values(db))
      expect(model.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ userId }) }),
      );
  });

  it('counts the six hand-entered records per day, without steps', async () => {
    db.sleepRecord.findMany.mockResolvedValue([
      { recordDate: day(0), durationMinutes: 420 },
      { recordDate: day(-1), durationMinutes: 480 },
    ]);
    db.caffeineFreeDay.findMany.mockResolvedValue([{ recordDate: day(-1) }]);
    db.caffeineRecord.findMany.mockResolvedValue([
      { recordDate: day(0), caffeineMg: new Prisma.Decimal(150) },
      { recordDate: day(0), caffeineMg: new Prisma.Decimal(60) },
    ]);
    // An empty main meal does not count.
    db.mealRecord.findMany.mockResolvedValue([
      { recordDate: day(0), kind: 'LUNCH', items: [{ name: '밥', energyKcal: 300 }] },
      { recordDate: day(0), kind: 'DINNER', items: [{ name: '국' }] },
      // A snack adds calories but is not a meal.
      { recordDate: day(0), kind: 'SNACK', items: [{ name: '빵', energyKcal: 250 }] },
      { recordDate: day(-1), items: [] },
    ]);
    db.conditionRecord.findMany.mockResolvedValue([{ recordDate: day(-2), score: 70 }]);
    db.activitySession.findMany.mockResolvedValue([
      { recordDate: day(0), kind: 'SHOULDER_CROSS_BODY', durationSeconds: 20 },
      { recordDate: day(0), kind: 'UPPER_BODY_STRETCH', durationSeconds: 30 },
      { recordDate: day(0), kind: 'NECK_STRETCH', durationSeconds: 20 },
      { recordDate: day(0), kind: 'ARMS_FORWARD_STRETCH', durationSeconds: 10 },
      { recordDate: day(0), kind: 'MEDITATION', durationSeconds: 300 },
    ]);
    db.dailyAppMetric.findMany.mockResolvedValue([{ steps: 6000 }, { steps: 7001 }]);

    const { body } = (await overview().expect(200)) as { body: Record<string, unknown> };

    expect(body.days).toEqual([
      { date: addDays(today, -2), count: 1 },
      { date: addDays(today, -1), count: 2 },
      { date: today, count: 5 },
    ]);
    expect(body.recordedDays).toBe(3);
    expect(body.streak).toBe(3);
    expect(body.summary).toEqual(
      expect.objectContaining({
        sleep: { averageMinutes: 450 },
        condition: { averageScore: 70 },
        meal: { mealsPerDay: 2, kcalPerDay: 550 },
        // 210mg today and a caffeine-free day yesterday.
        caffeine: { averageMg: 105 },
        stretching: { thisWeek: 4 },
        meditation: { thisMonthMinutes: 5 },
        steps: { averageSteps: 6501 },
      }),
    );
  });
});
