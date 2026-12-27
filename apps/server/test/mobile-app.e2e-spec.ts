import { UnauthorizedException, type INestApplication } from '@nestjs/common';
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
import { koreanDay } from '../src/common/korean-day.js';
import { configureApp } from '../src/config/configure-app.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { AuthService, hashToken } from '../src/modules/auth/auth.service.js';
import { GoogleOidcService } from '../src/modules/auth/google-oidc.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const origin = 'http://localhost:3000';
const sessionToken = 'a'.repeat(43);
const csrfToken = 'b'.repeat(43);
const deviceToken = 'd'.repeat(43);
const nonce = 'n'.repeat(43);
const userId = 'session-user';
const deviceId = '6f0b1a6e-3f43-4f1e-9a51-2a8d7c1e0b11';
const today = () => koreanDay(new Date()).recordDate;
const daysAgo = (days: number) =>
  new Date(Date.parse(today()) - days * 86_400_000).toISOString().slice(0, 10);

type Fn = (args: unknown) => Promise<unknown>;
const nonces = {
  deleteMany: jest.fn<Fn>().mockResolvedValue({ count: 1 }),
  create: jest.fn<Fn>().mockResolvedValue({}),
};
const users = {
  upsert: jest.fn<Fn>().mockResolvedValue({ id: userId }),
  deleteMany: jest.fn<Fn>().mockResolvedValue({ count: 0 }),
  updateMany: jest.fn<Fn>().mockResolvedValue({ count: 0 }),
};
let connectedOn = daysAgo(3);
const devices = {
  findUnique: jest.fn<Fn>(),
  upsert: jest.fn<Fn>(),
  deleteMany: jest.fn<Fn>().mockResolvedValue({ count: 1 }),
  updateMany: jest.fn<Fn>().mockResolvedValue({ count: 1 }),
};
const metrics = {
  upsert: jest.fn<Fn>().mockResolvedValue({}),
  findUnique: jest.fn<Fn>().mockResolvedValue(null),
  findMany: jest.fn<Fn>().mockResolvedValue([]),
};
const table = () => ({
  findMany: jest.fn<Fn>().mockResolvedValue([]),
  findFirst: jest.fn<Fn>().mockResolvedValue(null),
  findUnique: jest.fn<Fn>().mockResolvedValue(null),
  create: jest.fn<Fn>().mockResolvedValue({}),
  deleteMany: jest.fn<Fn>().mockResolvedValue({ count: 0 }),
});
const records = {
  sleepRecord: table(),
  conditionRecord: table(),
  mealRecord: table(),
  caffeineRecord: table(),
  caffeineFreeDay: table(),
  foodCalorie: table(),
  activitySession: table(),
};
const profiles = { findUnique: jest.fn<Fn>().mockResolvedValue(null) };
const client = {
  appSignInNonce: nonces,
  user: users,
  appDevice: devices,
  dailyAppMetric: metrics,
  userProfile: profiles,
  ...records,
  $transaction: jest.fn((work: unknown) =>
    typeof work === 'function'
      ? (work as (tx: unknown) => Promise<unknown>)(client)
      : Promise.all(work as Promise<unknown>[]),
  ),
};
const verifyIdToken = jest.fn<(token: string, nonce: string) => Promise<string>>();

describe('Android app API', () => {
  let app: INestApplication<Server>;
  const http = () => request(app.getHttpServer());
  const phone = (test: request.Test) => test.set('Authorization', `Bearer ${deviceToken}`);
  const browser = (test: request.Test) =>
    test.set('Cookie', `commit_health_session=${sessionToken}`).set('Origin', origin);
  const browserWrite = (test: request.Test) => browser(test).set('X-CSRF-Token', csrfToken);
  const signIn = () =>
    http().post('/api/app/auth/google').send({ idToken: 'id-token', nonce, deviceName: 'Galaxy' });
  const sync = (days: unknown[]) => phone(http().put('/api/app/metrics')).send({ days });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(
        new ConfigService({
          NODE_ENV: 'test',
          CORS_ORIGIN: origin,
          FRONTEND_URL: origin,
          GEMINI_API_KEY: 'test-key',
        }),
      )
      .overrideProvider(PrismaService)
      .useValue({ client })
      .overrideProvider(AuthService)
      .useValue({
        resolveSession: (token?: string) =>
          token === sessionToken ? { user: { id: userId }, csrfToken } : null,
      })
      .overrideProvider(GoogleOidcService)
      .useValue({ verifyIdToken })
      .compile();
    app = moduleRef.createNestApplication<INestApplication<Server>>();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    connectedOn = daysAgo(3);
    nonces.deleteMany.mockResolvedValue({ count: 1 });
    metrics.findUnique.mockResolvedValue(null);
    metrics.findMany.mockResolvedValue([]);
    profiles.findUnique.mockResolvedValue(null);
    for (const model of Object.values(records)) {
      model.findMany.mockResolvedValue([]);
      model.findFirst.mockResolvedValue(null);
    }
    verifyIdToken.mockResolvedValue('google-sub');
    devices.findUnique.mockImplementation((args) => {
      const where = (args as { where: { tokenHash?: string } }).where;
      return Promise.resolve(
        where.tokenHash === hashToken(deviceToken)
          ? { id: deviceId, userId, connectedOn: new Date(connectedOn) }
          : null,
      );
    });
    devices.upsert.mockImplementation(() =>
      Promise.resolve({ connectedOn: new Date(connectedOn) }),
    );
  });
  afterAll(() => app?.close());

  describe('sign-in', () => {
    it('issues a single-use nonce without a browser session', async () => {
      const body = (await http().post('/api/app/auth/nonce').expect(201)).body as {
        nonce: string;
      };
      expect(body.nonce).toMatch(/^[A-Za-z0-9_-]{43}$/);
      const stored = nonces.create.mock.calls[0][0] as { data: { nonceHash: string } };
      expect(stored.data.nonceHash).toBe(hashToken(body.nonce));
    });

    it('links the Google account and returns a phone token', async () => {
      const body = (await signIn().expect(201)).body as { token: string };
      expect(verifyIdToken).toHaveBeenCalledWith('id-token', nonce);
      expect(body).toEqual({ token: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/), connectedOn });
      expect(users.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ where: { googleSub: 'google-sub' } }),
      );
      // Only the token hash is stored, and the account keeps a single device.
      expect(devices.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId },
          update: expect.objectContaining({ tokenHash: hashToken(body.token) }),
        }),
      );
    });

    it('rejects an unknown or reused nonce', async () => {
      nonces.deleteMany.mockResolvedValue({ count: 0 });
      await signIn().expect(400);
      expect(devices.upsert).not.toHaveBeenCalled();
    });

    it('rejects an invalid Google identity before using the nonce', async () => {
      verifyIdToken.mockRejectedValue(new UnauthorizedException('Invalid identity'));
      await signIn().expect(401);
      expect(nonces.deleteMany).not.toHaveBeenCalled();
    });

    it('rejects malformed sign-in input', async () => {
      await http()
        .post('/api/app/auth/google')
        .send({ idToken: 'id-token', nonce: 'short', deviceName: 'Galaxy' })
        .expect(400);
      await http().post('/api/app/auth/google').send({ idToken: 'id-token', nonce }).expect(400);
      expect(verifyIdToken).not.toHaveBeenCalled();
    });
  });

  describe('metric upload', () => {
    it('stores steps and distance with a phone token and no CSRF token', async () => {
      await sync([
        { recordDate: today(), steps: 4321, distanceMeters: 3100 },
        { recordDate: daysAgo(1), steps: null, distanceMeters: null },
      ]).expect(204);
      expect(metrics.upsert).toHaveBeenCalledTimes(2);
      expect(metrics.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId_recordDate: { userId, recordDate: new Date(today()) } },
          update: { steps: 4321, distanceMeters: 3100 },
        }),
      );
      expect(metrics.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ update: { steps: null, distanceMeters: null } }),
      );
      expect(devices.updateMany).toHaveBeenCalled();
    });

    it('requires a valid phone token and ignores browser sessions', async () => {
      const day = [{ recordDate: today(), steps: 1, distanceMeters: 1 }];
      await http().put('/api/app/metrics').send({ days: day }).expect(401);
      await browserWrite(http().put('/api/app/metrics')).send({ days: day }).expect(401);
      await http()
        .put('/api/app/metrics')
        .set('Authorization', `Bearer ${'x'.repeat(43)}`)
        .send({ days: day })
        .expect(401);
      expect(metrics.upsert).not.toHaveBeenCalled();
    });

    it('rejects a day before the phone was linked', async () => {
      await sync([{ recordDate: daysAgo(4), steps: 1, distanceMeters: 1 }]).expect(400);
      expect(metrics.upsert).not.toHaveBeenCalled();
    });

    it.each([
      ['a future day', () => [{ recordDate: daysAgo(-1), steps: 1, distanceMeters: 1 }]],
      [
        'a duplicate day',
        () => [
          { recordDate: today(), steps: 1, distanceMeters: 1 },
          { recordDate: today(), steps: 2, distanceMeters: 2 },
        ],
      ],
      ['an impossible date', () => [{ recordDate: '2026-02-31', steps: 1, distanceMeters: 1 }]],
    ])('rejects %s', async (_name, days) => {
      connectedOn = '2026-01-01';
      await sync(days()).expect(400);
      expect(metrics.upsert).not.toHaveBeenCalled();
    });

    it('rejects days older than the sync window even after a long link', async () => {
      connectedOn = '2026-01-01';
      await sync([{ recordDate: daysAgo(8), steps: 1, distanceMeters: 1 }]).expect(400);
      await sync([{ recordDate: daysAgo(7), steps: 1, distanceMeters: 1 }]).expect(204);
    });

    it.each([
      ['negative steps', { steps: -1, distanceMeters: 0 }],
      ['implausible steps', { steps: 100_001, distanceMeters: 0 }],
      ['implausible distance', { steps: 0, distanceMeters: 150_001 }],
      ['fractional steps', { steps: 1.5, distanceMeters: 0 }],
      ['missing distance', { steps: 10 }],
    ])('rejects %s', async (_name, values) => {
      await sync([{ recordDate: today(), ...values }]).expect(400);
      expect(metrics.upsert).not.toHaveBeenCalled();
    });

    it('rejects empty and oversized uploads', async () => {
      await sync([]).expect(400);
      const nine = Array.from({ length: 9 }, () => ({
        recordDate: today(),
        steps: 1,
        distanceMeters: 1,
      }));
      await sync(nine).expect(400);
    });

    it('lets the phone unlink itself', async () => {
      await phone(http().delete('/api/app/auth/session')).expect(204);
      expect(devices.deleteMany).toHaveBeenCalledWith({ where: { id: deviceId } });
    });
  });

  describe('website', () => {
    it('shows the linked phone and today metrics for the session user only', async () => {
      devices.findUnique.mockResolvedValue({
        name: 'Galaxy',
        connectedOn: new Date(connectedOn),
        lastSeenAt: new Date('2026-11-30T03:00:00.000Z'),
      });
      const device = await browser(http().get('/api/app/device')).expect(200);
      expect(device.body).toEqual({
        device: { name: 'Galaxy', connectedOn, lastSeenAt: '2026-11-30T03:00:00.000Z' },
      });
      expect(devices.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId } }),
      );

      metrics.findUnique.mockResolvedValue({
        steps: 5000,
        distanceMeters: 3600,
        updatedAt: new Date('2026-11-30T03:00:00.000Z'),
      });
      const { body } = (await browser(http().get('/api/app/metrics/today')).expect(200)) as {
        body: unknown;
      };
      expect(body).toMatchObject({
        recordDate: today(),
        steps: 5000,
        distanceMeters: 3600,
        syncedAt: '2026-11-30T03:00:00.000Z',
      });
    });

    it('keeps no data distinct from zero', async () => {
      const { body } = (await browser(http().get('/api/app/metrics/today')).expect(200)) as {
        body: unknown;
      };
      expect(body).toMatchObject({ steps: null, distanceMeters: null, syncedAt: null });
    });

    it('requires a browser session, not a phone token', async () => {
      await phone(http().get('/api/app/device')).expect(401);
      await phone(http().get('/api/app/metrics/today')).expect(401);
    });

    it('requires CSRF to unlink the phone', async () => {
      await browser(http().delete('/api/app/device')).expect(403);
      expect(devices.deleteMany).not.toHaveBeenCalled();
      await browserWrite(http().delete('/api/app/device')).expect(204);
      expect(devices.deleteMany).toHaveBeenCalledWith({ where: { userId } });
    });
  });

  describe('records for the phone', () => {
    it("reads the linked user's profile and today's records with the phone token", async () => {
      profiles.findUnique.mockResolvedValue({
        nickname: '민준',
        avatar: { hair: 'male-a' },
        dailyRecordTarget: 4,
        sleepGoalMinutes: 450,
        caffeineLimitMg: 400,
        stepsGoal: 8000,
      });
      records.sleepRecord.findFirst.mockResolvedValue({ durationMinutes: 465 });
      records.mealRecord.findMany.mockResolvedValue([
        { kind: 'BREAKFAST', items: [{ name: '밥' }], recordDate: new Date(today()) },
        { kind: 'LUNCH', items: [], recordDate: new Date(today()) },
      ]);
      records.caffeineFreeDay.findFirst.mockResolvedValue({ recordDate: new Date(today()) });

      const { body } = (await phone(http().get('/api/app/home')).expect(200)) as {
        body: Record<string, unknown>;
      };

      expect(profiles.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId } }),
      );
      expect(records.sleepRecord.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId, recordDate: new Date(today()) } }),
      );
      expect(body).toMatchObject({
        today: today(),
        profile: {
          nickname: '민준',
          avatar: { hair: 'male-a' },
          goals: { dailyRecordTarget: 4, sleepGoalMinutes: 450 },
        },
        records: {
          sleepMinutes: 465,
          conditionScore: null,
          meals: ['BREAKFAST'],
          caffeineMg: 0,
          stretching: null,
          meditationMinutes: null,
        },
      });
    });

    it('reads one record per day for the graphs and rejects unknown records', async () => {
      records.sleepRecord.findMany.mockResolvedValue([
        { recordDate: new Date(today()), durationMinutes: 420 },
      ]);
      const { body } = (await phone(http().get('/api/app/records/daily/sleep')).expect(200)) as {
        body: { days: unknown[] };
      };
      expect(body.days).toEqual([{ date: today(), value: 420 }]);
      await phone(http().get('/api/app/records/daily/weight')).expect(400);
    });

    it('requires a phone token, not a browser session', async () => {
      await http().get('/api/app/home').expect(401);
      await browser(http().get('/api/app/home')).expect(401);
      await browser(http().get('/api/app/records/daily/sleep')).expect(401);
      expect(profiles.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('quick record', () => {
    const save = (extra: object) =>
      phone(http().post('/api/app/quick-record')).send({
        recordDate: today(),
        requestId: '0b7e2f1c-55a4-4f0e-8a53-7a3b9c1d2e4f',
        meals: [],
        drinks: [],
        caffeineFree: false,
        ...extra,
      });
    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('drafts what was said without saving, leaving out foods already there', async () => {
      const answer = {
        meals: [
          { kind: 'LUNCH', name: '김치 찌개', portions: 1, kcal: 380 },
          { kind: 'LUNCH', name: '공깃밥', portions: 1, kcal: 280 },
        ],
      };
      jest.spyOn(globalThis, 'fetch').mockResolvedValue(
        Response.json({
          candidates: [{ content: { parts: [{ text: JSON.stringify(answer) }] } }],
        }),
      );
      records.mealRecord.findMany.mockResolvedValue([
        {
          id: 'm',
          kind: 'LUNCH',
          revision: 1,
          recordDate: new Date(today()),
          items: [{ id: 'i', source: 'MANUAL', name: '김치찌개' }],
        },
      ]);
      records.foodCalorie.findMany.mockResolvedValue([{ key: '공깃밥', kcal: 300 }]);
      const { body } = (await phone(http().post('/api/app/quick-record/draft'))
        .send({ text: '점심에 김치찌개랑 밥 먹었어' })
        .expect(200)) as { body: unknown };
      expect(body).toMatchObject({
        recordDate: today(),
        sleep: null,
        meals: [{ kind: 'LUNCH', name: '공깃밥', kcal: 300 }],
        already: ['김치 찌개'],
        question: null,
      });
      expect(records.mealRecord.create).not.toHaveBeenCalled();
    });

    it('hides why the AI failed', async () => {
      jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('secret detail'));
      const { body } = (await phone(http().post('/api/app/quick-record/draft'))
        .send({ text: '커피 마셨어' })
        .expect(503)) as { body: unknown };
      expect(JSON.stringify(body)).not.toContain('secret');
    });

    it("saves the confirmed records for the linked user and reports the one it can't", async () => {
      const drink = { catalogId: null, name: '아메리카노', caffeineMg: 150, time: '00:00' };
      records.caffeineRecord.findMany.mockResolvedValue([
        {
          id: 'c',
          drinkName: '아메리카노',
          caffeineMg: new Prisma.Decimal(150),
          consumedAt: new Date(`${today()}T00:00:00+09:00`),
        },
      ]);
      const { body } = (await save({
        sleep: { recordDate: today(), bedtime: '07:00', wakeTime: '07:00' },
        meals: [{ kind: 'DINNER', name: '비빔밥', portions: 1, kcal: 600 }],
        drinks: [drink, drink],
      }).expect(200)) as { body: unknown };
      expect(body).toMatchObject({ saved: ['meals', 'drinks'], failed: [{ part: 'sleep' }] });
      expect(records.mealRecord.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          userId,
          kind: 'DINNER',
          items: [expect.objectContaining({ name: '비빔밥', energyKcal: 600 })],
        }),
      });
      // One of the two cups was already stored by an earlier try.
      expect(records.caffeineRecord.create).toHaveBeenCalledTimes(1);
    });

    it('rejects another day, bad input and a browser session', async () => {
      await save({ recordDate: daysAgo(1) }).expect(409);
      await save({ meals: [{ kind: 'LUNCH', name: '', portions: 1 }] }).expect(400);
      await phone(http().post('/api/app/quick-record/draft')).send({ text: ' ' }).expect(400);
      await browserWrite(http().post('/api/app/quick-record/draft'))
        .send({ text: '밥' })
        .expect(401);
    });
  });
});
