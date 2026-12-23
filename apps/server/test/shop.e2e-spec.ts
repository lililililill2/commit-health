import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Server } from 'node:http';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/config/configure-app.js';
import { koreanDay } from '../src/common/korean-day.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { addDays } from '../src/modules/records/records-overview.js';
import { RecordsService } from '../src/modules/records/records.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const origin = 'http://localhost:3000';
const sessionToken = 'a'.repeat(43);
const csrfToken = 'b'.repeat(43);
const me = '11111111-1111-4111-8111-111111111111';
const friend = '22222222-2222-4222-8222-222222222222';
const friendshipId = '33333333-3333-4333-8333-333333333333';
const giftId = '44444444-4444-4444-8444-444444444444';

type Fn = (args: unknown) => Promise<unknown>;
const db = {
  userProfile: {
    findUnique: jest.fn<Fn>(),
    findUniqueOrThrow: jest.fn<Fn>(),
    update: jest.fn<Fn>(),
  },
  shopPurchase: { findMany: jest.fn<Fn>(), create: jest.fn<Fn>() },
  roomDesign: {
    findMany: jest.fn<Fn>(),
    deleteMany: jest.fn<Fn>(),
    createMany: jest.fn<Fn>(),
  },
  dailyAppMetric: { findMany: jest.fn<Fn>() },
  coinSettlement: { findUnique: jest.fn<Fn>(), upsert: jest.fn<Fn>() },
  retrospectiveReward: { findMany: jest.fn<Fn>() },
  friendship: { findFirst: jest.fn<Fn>() },
  coinGift: {
    aggregate: jest.fn<Fn>(),
    findMany: jest.fn<Fn>(),
    count: jest.fn<Fn>(),
    create: jest.fn<Fn>(),
    updateMany: jest.fn<Fn>(),
  },
  $queryRaw: jest.fn<Fn>(),
  $transaction: jest.fn<(action: (tx: unknown) => Promise<unknown>) => Promise<unknown>>(),
};
const records = { overview: jest.fn<Fn>() };
const today = koreanDay(new Date()).recordDate;
const campParts = [
  'world-camp',
  'wall-log',
  'floor-grass',
  'bed-tent',
  'table-campfire',
  'coffee-barrel',
  'rug-grass',
  'plant-mushroom',
];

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
    db.roomDesign.findMany.mockResolvedValue([]);
    db.roomDesign.deleteMany.mockResolvedValue({ count: 0 });
    db.roomDesign.createMany.mockResolvedValue({ count: 1 });
    db.$queryRaw.mockResolvedValue([]);
    db.dailyAppMetric.findMany.mockResolvedValue([]);
    db.coinSettlement.findUnique.mockResolvedValue(null);
    db.coinSettlement.upsert.mockResolvedValue({});
    db.retrospectiveReward.findMany.mockResolvedValue([]);
    db.friendship.findFirst.mockResolvedValue({ requesterId: me, addresseeId: friend });
    db.coinGift.aggregate.mockResolvedValue({ _sum: { coins: null } });
    db.coinGift.findMany.mockResolvedValue([]);
    db.coinGift.count.mockResolvedValue(0);
    db.coinGift.create.mockResolvedValue({});
    db.coinGift.updateMany.mockResolvedValue({ count: 1 });
    db.$transaction.mockImplementation((action) => action(db));
    // Three days: 6 records (goal met), 4 records (goal met, today), 2 records (not met).
    records.overview.mockResolvedValue({
      from: '2026-01-05',
      days: [
        { date: '2026-12-01', count: 6 },
        { date: '2026-12-02', count: 2 },
        { date: today, count: 4 },
      ],
    });
  });
  afterAll(() => app?.close());

  it('lets a bought pet move in instead of the one before', async () => {
    db.shopPurchase.findMany.mockResolvedValue([{ itemId: 'pet-dog', price: 500 }]);
    db.roomDesign.findMany.mockResolvedValue([{ slot: 'pet', itemId: 'pet-dog' }]);
    const { body } = (await session(http().put('/api/shop/room'))
      .set('X-CSRF-Token', csrfToken)
      .send({ itemId: 'pet-dog', on: true })
      .expect(200)) as { body: { equipped: string[] } };
    expect(db.roomDesign.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: me, slot: { in: ['pet'] } } }),
    );
    expect(body.equipped).toEqual(['pet-dog']);
  });

  it('requires a session for the wallet and CSRF for purchases', async () => {
    await http().get('/api/shop/wallet').expect(401);
    await session(http().post('/api/shop/purchases')).send({ itemId: 'bed-cozy' }).expect(403);
    expect(db.shopPurchase.create).not.toHaveBeenCalled();
  });

  it('earns 10 coins a record and 5 per goal record on days that reach the goal', async () => {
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
    db.shopPurchase.findMany.mockResolvedValue([{ itemId: 'camp-set', price: 100 }]);
    const { body } = (await session(http().get('/api/shop/wallet')).expect(200)) as {
      body: { balance: number; owned: string[] };
    };
    expect(body.balance).toBe(60);
    expect(body.owned.sort()).toEqual([...campParts, 'camp-set'].sort());
  });

  it('buys at the server price under a per-user lock', async () => {
    await buy('bed-cozy').expect(200);
    expect(db.$queryRaw).toHaveBeenCalled();
    expect(db.shopPurchase.create).toHaveBeenCalledWith({
      data: { userId: me, itemId: 'bed-cozy', price: 150 },
    });
  });

  it('puts a head prop on the character when bought, and lets it be taken off', async () => {
    const equip = (on: boolean) =>
      session(http().put('/api/shop/room'))
        .set('X-CSRF-Token', csrfToken)
        .send({ itemId: 'santa-hat', on });
    const wearing = (head: string) =>
      db.userProfile.findUniqueOrThrow.mockResolvedValue({ avatar: { hair: 'male-a', head } });
    const saved = (head: string) => ({
      where: { userId: me },
      data: { avatar: { hair: 'male-a', head } },
    });

    await equip(true).expect(403);
    expect(db.userProfile.update).not.toHaveBeenCalled();
    wearing('none');
    await buy('santa-hat').expect(200);
    expect(db.shopPurchase.create).toHaveBeenCalledWith({
      data: { userId: me, itemId: 'santa-hat', price: 150 },
    });
    expect(db.userProfile.update).toHaveBeenLastCalledWith(saved('santa-hat'));

    db.shopPurchase.findMany.mockResolvedValue([{ itemId: 'santa-hat', price: 150 }]);
    await buy('santa-hat').expect(409);
    wearing('santa-hat');
    await equip(false).expect(200);
    expect(db.userProfile.update).toHaveBeenLastCalledWith(saved('none'));

    // Taking off a prop that is not worn leaves the other one alone.
    db.userProfile.update.mockClear();
    wearing('sprout');
    await equip(false).expect(200);
    expect(db.userProfile.update).not.toHaveBeenCalled();
    expect(db.roomDesign.deleteMany).not.toHaveBeenCalled();
  });

  it('gives back the coins of goods no longer sold', async () => {
    db.shopPurchase.findMany.mockResolvedValue([{ itemId: 'round-glasses', price: 120 }]);
    const { body } = (await session(http().get('/api/shop/wallet')).expect(200)) as {
      body: Record<string, unknown>;
    };
    expect(body).toMatchObject({ spent: 0, balance: 160, owned: [] });
  });

  it('puts a design on the room when bought, replacing what that part wore', async () => {
    await buy('bed-cozy').expect(200);
    expect(db.roomDesign.deleteMany).toHaveBeenCalledWith({
      where: { userId: me, slot: { in: ['bed'] } },
    });
    expect(db.roomDesign.createMany).toHaveBeenCalledWith({
      data: [{ userId: me, slot: 'bed', itemId: 'bed-cozy' }],
    });
  });

  it('puts on and takes off only owned designs, a set as all its parts', async () => {
    const equip = (itemId: string, on: unknown) =>
      session(http().put('/api/shop/room')).set('X-CSRF-Token', csrfToken).send({ itemId, on });
    await session(http().put('/api/shop/room')).send({ itemId: 'bed-cozy', on: true }).expect(403);
    await equip('bed-cozy', 'yes').expect(400);
    await equip('free-money', true).expect(404);
    await equip('bed-cozy', true).expect(403);
    expect(db.roomDesign.createMany).not.toHaveBeenCalled();

    db.shopPurchase.findMany.mockResolvedValue([{ itemId: 'camp-set', price: 0 }]);
    await equip('camp-set', true).expect(200);
    expect(db.roomDesign.createMany).toHaveBeenCalledWith({
      data: campParts.map((itemId) => ({ userId: me, slot: itemId.split('-')[0], itemId })),
    });
    db.roomDesign.findMany.mockResolvedValue([{ itemId: 'world-camp' }]);
    const { body } = (await equip('bed-tent', false).expect(200)) as {
      body: { equipped: string[] };
    };
    expect(db.roomDesign.deleteMany).toHaveBeenLastCalledWith({
      where: { userId: me, itemId: { in: ['bed-tent'] } },
    });
    expect(body.equipped).toEqual(['world-camp']);
  });

  it('refuses unknown items, owned items and too few coins', async () => {
    await buy('free-money').expect(404);
    await buy('constructor').expect(404);
    await buy('BAD id!').expect(400);
    db.shopPurchase.findMany.mockResolvedValue([{ itemId: 'bed-cozy', price: 150 }]);
    await buy('bed-cozy').expect(409);
    await buy('bed-tent').expect(400);
    // A package whose contents were all bought one by one would give nothing.
    db.shopPurchase.findMany.mockResolvedValue(campParts.map((itemId) => ({ itemId, price: 0 })));
    await buy('camp-set').expect(409);
    expect(db.shopPurchase.create).not.toHaveBeenCalled();
  });

  it('scales the goal bonus with the goal and adds step tiers and opened gifts', async () => {
    db.userProfile.findUnique.mockResolvedValue({ dailyRecordTarget: 2 });
    db.dailyAppMetric.findMany.mockResolvedValue([
      { recordDate: new Date('2026-12-01'), steps: 2_999 },
      { recordDate: new Date('2026-12-02'), steps: 6_000 },
      { recordDate: new Date(today), steps: 12_000 },
    ]);
    db.coinGift.aggregate.mockResolvedValue({ _sum: { coins: 20 } });
    db.retrospectiveReward.findMany.mockResolvedValue([
      { recordDate: new Date('2026-12-02'), coins: 10 },
      { recordDate: new Date(today), coins: 10 },
    ]);
    const { body } = (await session(http().get('/api/shop/wallet')).expect(200)) as {
      body: Record<string, unknown>;
    };
    // records (60+10)+(20+10)+(40+10) = 150, steps 0+15+30 = 45, gifts 20, look backs 20
    expect(body).toMatchObject({
      earned: 235,
      today: {
        records: 4,
        target: 2,
        coins: 50,
        steps: 12_000,
        stepCoins: 30,
        retrospective: true,
      },
      rule: { goalBonus: 10, gift: 10, retrospective: 10 },
    });
  });

  it('settles days two or more days old once, so later changes cannot rewrite them', async () => {
    const dayBefore = addDays(today, -2);
    // First visit: everything up to two days ago is settled with the goal at that time.
    await session(http().get('/api/shop/wallet')).expect(200);
    expect(db.coinSettlement.upsert).toHaveBeenCalledWith({
      where: { userId: me },
      create: { userId: me, settledThrough: new Date(dayBefore), coins: 100 },
      update: { settledThrough: new Date(dayBefore), coins: 100 },
    });

    // Later: a record backfilled on a settled day, a lower goal, and days past the overview's
    // year all leave the settled coins alone; only today is worked out live.
    db.coinSettlement.upsert.mockClear();
    db.coinSettlement.findUnique.mockResolvedValue({
      settledThrough: new Date(dayBefore),
      coins: 1_000,
    });
    db.userProfile.findUnique.mockResolvedValue({ dailyRecordTarget: 2 });
    records.overview.mockResolvedValue({
      from: '2026-01-05',
      days: [
        { date: '2026-12-01', count: 6 },
        { date: dayBefore, count: 6 },
        { date: today, count: 4 },
      ],
    });
    const { body } = (await session(http().get('/api/shop/wallet')).expect(200)) as {
      body: Record<string, unknown>;
    };
    // 1,000 settled + today (40 + 10)
    expect(body).toMatchObject({ earned: 1_050 });
    expect(db.coinSettlement.upsert).not.toHaveBeenCalled();
  });

  it('pays steps even before the first hand-entered record', async () => {
    records.overview.mockResolvedValue({ from: '2026-01-05', days: [] });
    db.dailyAppMetric.findMany.mockResolvedValue([{ recordDate: new Date(today), steps: 6_500 }]);
    const { body } = (await session(http().get('/api/shop/wallet')).expect(200)) as {
      body: Record<string, unknown>;
    };
    expect(body).toMatchObject({ earned: 15, today: { records: 0, stepCoins: 15 } });
    expect(db.dailyAppMetric.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: me, recordDate: { gte: new Date('2026-01-05T00:00:00.000Z') } },
      }),
    );
  });

  it('sends one free reminder a day per friend, three in all, without costing the sender', async () => {
    const send = (message: string, friendId = friendshipId) =>
      session(http().post('/api/shop/gifts'))
        .set('X-CSRF-Token', csrfToken)
        .send({ friendId, message });
    await session(http().post('/api/shop/gifts'))
      .send({ friendId: friendshipId, message: '물 마셔' })
      .expect(403);
    await send('   ').expect(400);
    await send('가'.repeat(41)).expect(400);
    await send('  물 마셔  ').expect(200);
    expect(db.coinGift.create).toHaveBeenCalledWith({
      data: {
        senderId: me,
        receiverId: friend,
        recordDate: new Date(today),
        message: '물 마셔',
        coins: 10,
      },
    });
    expect(db.shopPurchase.create).not.toHaveBeenCalled();

    db.coinGift.create.mockRejectedValueOnce(
      Object.assign(Object.create(Prisma.PrismaClientKnownRequestError.prototype) as object, {
        code: 'P2002',
      }),
    );
    await send('또').expect(409);
    db.coinGift.count.mockResolvedValue(3);
    await send('세 번 넘음').expect(409);
    db.friendship.findFirst.mockResolvedValue(null);
    await send('남남').expect(404);
  });

  it('lists unopened reminders and opens each only once', async () => {
    db.coinGift.findMany.mockResolvedValue([
      {
        id: giftId,
        message: '잠 좀 자라',
        coins: 10,
        createdAt: new Date('2026-12-22T01:00:00Z'),
        sender: { profile: { nickname: '철수' } },
      },
    ]);
    db.coinGift.count.mockResolvedValue(1);
    const { body } = (await session(http().get('/api/shop/gifts')).expect(200)) as {
      body: Record<string, unknown>;
    };
    expect(body).toEqual({
      inbox: [
        {
          id: giftId,
          from: '철수',
          message: '잠 좀 자라',
          coins: 10,
          sentAt: '2026-12-22T01:00:00.000Z',
        },
      ],
      remainingToday: 2,
    });
    const claim = () =>
      session(http().post(`/api/shop/gifts/${giftId}/claim`)).set('X-CSRF-Token', csrfToken);
    await claim().expect(200);
    expect(db.coinGift.updateMany).toHaveBeenCalledWith({
      where: { id: giftId, receiverId: me, claimedAt: null },
      data: { claimedAt: expect.any(Date) },
    });
    db.coinGift.updateMany.mockResolvedValue({ count: 0 });
    await claim().expect(404);
  });

  it('needs a profile', async () => {
    db.userProfile.findUnique.mockResolvedValue(null);
    await session(http().get('/api/shop/wallet')).expect(403);
  });
});
