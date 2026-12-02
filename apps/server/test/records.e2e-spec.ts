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
      { recordDate: day(0), items: [{ name: '밥' }] },
      { recordDate: day(0), items: [{ name: '국' }] },
      { recordDate: day(-1), items: [] },
    ]);
    db.conditionRecord.findMany.mockResolvedValue([{ recordDate: day(-2), score: 70 }]);
    db.activitySession.findMany.mockResolvedValue([
      { recordDate: day(0), kind: 'SHOULDER_CROSS_BODY', durationSeconds: 20 },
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
        meal: { mealsPerDay: 2 },
        // 210mg today and a caffeine-free day yesterday.
        caffeine: { averageMg: 105 },
        stretching: { thisWeek: 1 },
        meditation: { thisMonthMinutes: 5 },
        steps: { averageSteps: 6501 },
      }),
    );
  });
});
