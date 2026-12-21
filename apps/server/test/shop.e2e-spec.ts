import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Server } from 'node:http';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/config/configure-app.js';
import { koreanDay } from '../src/common/korean-day.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { RecordsService } from '../src/modules/records/records.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const origin = 'http://localhost:3000';
const sessionToken = 'a'.repeat(43);
const csrfToken = 'b'.repeat(43);
const me = '11111111-1111-4111-8111-111111111111';

type Fn = (args: unknown) => Promise<unknown>;
const db = {
  userProfile: { findUnique: jest.fn<Fn>() },
  shopPurchase: { findMany: jest.fn<Fn>(), create: jest.fn<Fn>() },
  $queryRaw: jest.fn<Fn>(),
  $transaction: jest.fn<(action: (tx: unknown) => Promise<unknown>) => Promise<unknown>>(),
};
const records = { overview: jest.fn<Fn>() };
const today = koreanDay(new Date()).recordDate;

describe('Shop', () => {
  let app: INestApplication<Server>;
  const http = () => request(app.getHttpServer());
  const session = (test: request.Test) =>
    test.set('Cookie', `commit_health_session=${sessionToken}`).set('Origin', origin);
  const buy = (itemId: string) =>
    session(http().post('/api/shop/purchases')).set('X-CSRF-Token', csrfToken).send({ itemId });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService({ NODE_ENV: 'test', CORS_ORIGIN: origin, FRONTEND_URL: origin }))
      .overrideProvider(PrismaService)
      .useValue({ client: db })
      .overrideProvider(RecordsService)
      .useValue(records)
      .overrideProvider(AuthService)
      .useValue({
        resolveSession: (token?: string) =>
          token === sessionToken ? { user: { id: me }, csrfToken } : null,
      })
      .compile();
    app = moduleRef.createNestApplication<INestApplication<Server>>();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    db.userProfile.findUnique.mockResolvedValue({ dailyRecordTarget: 4 });
    db.shopPurchase.findMany.mockResolvedValue([]);
    db.shopPurchase.create.mockResolvedValue({});
    db.$queryRaw.mockResolvedValue([]);
    db.$transaction.mockImplementation((action) => action(db));
    // Three days: 6 records (goal met), 4 records (goal met, today), 2 records (not met).
    records.overview.mockResolvedValue({
      days: [
        { date: '2026-12-01', count: 6 },
        { date: '2026-12-02', count: 2 },
        { date: today, count: 4 },
      ],
    });
  });
  afterAll(() => app?.close());

  it('requires a session for the wallet and CSRF for purchases', async () => {
    await http().get('/api/shop/wallet').expect(401);
    await session(http().post('/api/shop/purchases')).send({ itemId: 'star-pin' }).expect(403);
    expect(db.shopPurchase.create).not.toHaveBeenCalled();
  });

  it('earns 10 coins a record and 20 more on days that reach the goal', async () => {
    const { body } = (await session(http().get('/api/shop/wallet')).expect(200)) as {
      body: Record<string, unknown>;
    };
    // (60 + 20) + 20 + (40 + 20)
    expect(body).toMatchObject({
      earned: 160,
      spent: 0,
      balance: 160,
      today: { records: 4, target: 4, coins: 60, bonus: true },
      owned: [],
    });
  });

  it('subtracts what was spent and opens packages into their contents', async () => {
    db.shopPurchase.findMany.mockResolvedValue([{ itemId: 'all-nighter', price: 100 }]);
    const { body } = (await session(http().get('/api/shop/wallet')).expect(200)) as {
      body: { balance: number; owned: string[] };
    };
    expect(body.balance).toBe(60);
    expect(body.owned.sort()).toEqual(
      ['all-nighter', 'desk-lamp', 'round-glasses', 'starry-night'].sort(),
    );
  });

  it('buys at the server price under a per-user lock', async () => {
    await buy('star-pin').expect(200);
    expect(db.$queryRaw).toHaveBeenCalled();
    expect(db.shopPurchase.create).toHaveBeenCalledWith({
      data: { userId: me, itemId: 'star-pin', price: 90 },
    });
  });

  it('refuses unknown items, owned items and too few coins', async () => {
    await buy('free-money').expect(404);
    await buy('BAD id!').expect(400);
    db.shopPurchase.findMany.mockResolvedValue([{ itemId: 'star-pin', price: 90 }]);
    await buy('star-pin').expect(409);
    await buy('cherry-field').expect(400);
    expect(db.shopPurchase.create).not.toHaveBeenCalled();
  });

  it('needs a profile', async () => {
    db.userProfile.findUnique.mockResolvedValue(null);
    await session(http().get('/api/shop/wallet')).expect(403);
  });
});
