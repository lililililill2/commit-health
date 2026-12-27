import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Server } from 'node:http';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/config/configure-app.js';
import { pairKeyOf } from '../src/modules/friends/friends.service.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { RecordsService } from '../src/modules/records/records.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const origin = 'http://localhost:3000';
const sessionToken = 'a'.repeat(43);
const csrfToken = 'b'.repeat(43);
const me = '11111111-1111-4111-8111-111111111111';
const friend = '22222222-2222-4222-8222-222222222222';
const stranger = '33333333-3333-4333-8333-333333333333';
const requestId = '44444444-4444-4444-8444-444444444444';
const avatar = { hair: 'male-a' };
const at = new Date('2026-12-21T01:00:00.000Z');

type Fn = (args: unknown) => Promise<unknown>;
const none = () => jest.fn<Fn>().mockResolvedValue([]);
const db = {
  $queryRaw: jest.fn<Fn>(),
  userProfile: { findUnique: jest.fn<Fn>(), findMany: jest.fn<Fn>() },
  friendship: {
    findMany: jest.fn<Fn>(),
    findUnique: jest.fn<Fn>(),
    findFirst: jest.fn<Fn>(),
    count: jest.fn<Fn>(),
    create: jest.fn<Fn>(),
    updateMany: jest.fn<Fn>(),
    deleteMany: jest.fn<Fn>(),
  },
  sleepRecord: { findMany: none() },
  conditionRecord: { findMany: none() },
  caffeineRecord: { findMany: none() },
  caffeineFreeDay: { findMany: none() },
  activitySession: { findMany: none() },
  mealRecord: { findMany: none() },
  dailyAppMetric: { findMany: jest.fn<Fn>() },
  coinGift: { findMany: jest.fn<Fn>() },
  roomDesign: { findMany: jest.fn<Fn>(() => Promise.resolve([{ itemId: 'bed-cozy' }])) },
};
const records = { overview: jest.fn<Fn>() };

/** Profiles by user id and by nickname: me has one, friend is "건강친구". */
function profilesExist({ mine = true } = {}) {
  db.userProfile.findUnique.mockImplementation((args) => {
    const where = (args as { where: { userId?: string; nickname?: string } }).where;
    if (where.userId === me) return Promise.resolve(mine ? { userId: me } : null);
    if (where.userId === friend)
      return Promise.resolve({ nickname: '건강친구', avatar, dailyRecordTarget: 4 });
    if (where.nickname === '건강친구') return Promise.resolve({ userId: friend });
    if (where.nickname === '나야나') return Promise.resolve({ userId: me });
    if (where.nickname === '떠나는중')
      return Promise.resolve({ userId: 'leaving', user: { deletionRequestedAt: new Date() } });
    return Promise.resolve(null);
  });
}

describe('Friends', () => {
  let app: INestApplication<Server>;
  const http = () => request(app.getHttpServer());
  const session = (test: request.Test) =>
    test.set('Cookie', `commit_health_session=${sessionToken}`).set('Origin', origin);
  const write = (test: request.Test) => session(test).set('X-CSRF-Token', csrfToken);
  const ask = (nickname: string) => write(http().post('/api/friends/requests')).send({ nickname });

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
    profilesExist();
    db.friendship.findUnique.mockResolvedValue(null);
    db.friendship.count.mockResolvedValue(0);
    db.friendship.create.mockResolvedValue({ id: requestId });
    db.friendship.updateMany.mockResolvedValue({ count: 1 });
    db.friendship.deleteMany.mockResolvedValue({ count: 1 });
    db.friendship.findMany.mockResolvedValue([]);
    db.friendship.findFirst.mockResolvedValue(null);
    db.dailyAppMetric.findMany.mockResolvedValue([]);
    db.coinGift.findMany.mockResolvedValue([]);
    for (const table of [
      db.sleepRecord,
      db.conditionRecord,
      db.caffeineRecord,
      db.caffeineFreeDay,
      db.activitySession,
      db.mealRecord,
    ])
      table.findMany.mockResolvedValue([]);
  });
  afterAll(() => app?.close());

  it('requires a session for reads and CSRF for writes', async () => {
    await http().get('/api/friends').expect(401);
    await session(http().post('/api/friends/requests')).send({ nickname: '건강친구' }).expect(403);
    await session(http().delete(`/api/friends/${requestId}`)).expect(403);
    expect(db.friendship.create).not.toHaveBeenCalled();
    expect(db.friendship.deleteMany).not.toHaveBeenCalled();
  });

  it('sends a request to the exact nickname', async () => {
    const { body } = (await ask('건강친구').expect(201)) as { body: unknown };
    expect(body).toEqual({ id: requestId, status: 'PENDING' });
    expect(db.friendship.create).toHaveBeenCalledWith({
      data: { requesterId: me, addresseeId: friend, pairKey: pairKeyOf(me, friend) },
      select: { id: true },
    });
  });

  it('rejects unknown names, my own name and invalid names', async () => {
    await ask('없는사람').expect(404);
    // Someone who asked to delete the account is not found until they sign in again.
    await ask('떠나는중').expect(404);
    await ask('나야나').expect(400);
    await ask('a').expect(400);
    await write(http().post('/api/friends/requests'))
      .send({ nickname: '건강친구', x: 1 })
      .expect(400);
    expect(db.friendship.create).not.toHaveBeenCalled();
  });

  it('asks for a profile before sending requests', async () => {
    profilesExist({ mine: false });
    await ask('건강친구').expect(403);
    expect(db.friendship.create).not.toHaveBeenCalled();
  });

  it('refuses duplicates and accepts a request the other user already sent', async () => {
    db.friendship.findUnique.mockResolvedValue({
      id: requestId,
      requesterId: me,
      status: 'PENDING',
    });
    await ask('건강친구').expect(409);
    db.friendship.findUnique.mockResolvedValue({
      id: requestId,
      requesterId: friend,
      status: 'ACCEPTED',
    });
    await ask('건강친구').expect(409);

    db.friendship.findUnique.mockResolvedValue({
      id: requestId,
      requesterId: friend,
      status: 'PENDING',
    });
    const { body } = (await ask('건강친구').expect(201)) as { body: unknown };
    expect(body).toEqual({ id: requestId, status: 'ACCEPTED' });
    expect(db.friendship.updateMany).toHaveBeenCalledWith({
      where: { id: requestId, addresseeId: me, status: 'PENDING' },
      data: { status: 'ACCEPTED' },
    });
    expect(db.friendship.create).not.toHaveBeenCalled();
  });

  it('limits friends and sent requests', async () => {
    db.friendship.count.mockResolvedValue(50);
    await ask('건강친구').expect(409);
    expect(db.friendship.create).not.toHaveBeenCalled();
    // Accepting is the other way in, so it is limited too.
    await write(http().post(`/api/friends/requests/${requestId}/accept`)).expect(409);
    expect(db.friendship.updateMany).not.toHaveBeenCalled();
  });

  it('lets only the receiver accept, and only a party remove', async () => {
    await write(http().post(`/api/friends/requests/${requestId}/accept`)).expect(200);
    expect(db.friendship.updateMany).toHaveBeenCalledWith({
      where: { id: requestId, addresseeId: me, status: 'PENDING' },
      data: { status: 'ACCEPTED' },
    });
    db.friendship.updateMany.mockResolvedValue({ count: 0 });
    await write(http().post(`/api/friends/requests/${requestId}/accept`)).expect(404);

    await write(http().delete(`/api/friends/${requestId}`)).expect(204);
    expect(db.friendship.deleteMany).toHaveBeenCalledWith({
      where: { id: requestId, OR: [{ requesterId: me }, { addresseeId: me }] },
    });
    db.friendship.deleteMany.mockResolvedValue({ count: 0 });
    await write(http().delete(`/api/friends/${requestId}`)).expect(404);
    await write(http().delete('/api/friends/not-a-uuid')).expect(400);
  });

  it('lists friends with only whether they recorded today, and requests both ways', async () => {
    const profile = (nickname: string) => ({ profile: { nickname, avatar, dailyRecordTarget: 4 } });
    db.friendship.findMany.mockResolvedValue([
      {
        id: 'f1',
        status: 'ACCEPTED',
        requesterId: me,
        addresseeId: friend,
        createdAt: at,
        updatedAt: at,
        requester: profile('나야나'),
        addressee: profile('건강친구'),
      },
      {
        id: 'r1',
        status: 'PENDING',
        requesterId: stranger,
        addresseeId: me,
        createdAt: at,
        updatedAt: at,
        requester: profile('처음본사람'),
        addressee: profile('나야나'),
      },
      {
        id: 's1',
        status: 'PENDING',
        requesterId: me,
        addresseeId: stranger,
        createdAt: at,
        updatedAt: at,
        requester: profile('나야나'),
        addressee: profile('보낸사람'),
      },
    ]);
    db.sleepRecord.findMany.mockResolvedValue([{ userId: friend }]);
    db.caffeineFreeDay.findMany.mockResolvedValue([{ userId: friend }]);

    const { body } = (await session(http().get('/api/friends')).expect(200)) as { body: unknown };
    expect(body).toEqual({
      friends: [
        {
          id: 'f1',
          nickname: '건강친구',
          avatar,
          doneToday: 2,
          dailyRecordTarget: 4,
          done: {
            sleep: true,
            caffeine: true,
            condition: false,
            meal: false,
            stretch: false,
            meditate: false,
            steps: false,
          },
          giftedToday: false,
          since: at.toISOString(),
        },
      ],
      received: [{ id: 'r1', nickname: '처음본사람', avatar, requestedAt: at.toISOString() }],
      sent: [{ id: 's1', nickname: '보낸사람', requestedAt: at.toISOString() }],
    });
    expect(db.friendship.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: [{ requesterId: me }, { addresseeId: me }],
          // Accounts waiting to be deleted are hidden from friends.
          requester: { deletionRequestedAt: null },
          addressee: { deletionRequestedAt: null },
        },
      }),
    );
    // Only accepted friends are checked, never the pending ones.
    expect(db.sleepRecord.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: { in: [friend] } }),
      }),
    );
  });

  it("opens only an accepted friend's room", async () => {
    await session(http().get(`/api/friends/${requestId}/room`)).expect(404);
    expect(db.friendship.findFirst).toHaveBeenCalledWith({
      where: {
        id: requestId,
        status: 'ACCEPTED',
        OR: [{ requesterId: me }, { addresseeId: me }],
        requester: { deletionRequestedAt: null },
        addressee: { deletionRequestedAt: null },
      },
      select: { requesterId: true, addresseeId: true },
    });
    await session(http().get('/api/friends/not-a-uuid/room')).expect(400);
    await http().get(`/api/friends/${requestId}/room`).expect(401);
  });

  it("shows a friend's room as done or not per record, without values", async () => {
    db.friendship.findFirst.mockResolvedValue({ requesterId: friend, addresseeId: me });
    db.mealRecord.findMany.mockResolvedValue([
      { userId: friend, items: [{ name: '밥' }] },
      { userId: friend, items: [] },
    ]);
    db.activitySession.findMany.mockResolvedValue([{ userId: friend, kind: 'MEDITATION' }]);
    db.dailyAppMetric.findMany.mockResolvedValue([{ userId: friend }]);
    records.overview.mockResolvedValue({
      today: '2026-12-21',
      days: [
        { date: '2026-09-01', count: 5 },
        { date: '2026-10-05', count: 1 },
        { date: '2026-12-20', count: 3 },
      ],
      summary: { sleep: { averageMinutes: 420 } },
    });

    const { body } = (await session(http().get(`/api/friends/${requestId}/room`)).expect(200)) as {
      body: unknown;
    };
    expect(body).toEqual({
      nickname: '건강친구',
      avatar,
      dailyRecordTarget: 4,
      doneToday: 2,
      done: {
        sleep: false,
        caffeine: false,
        condition: false,
        meal: true,
        stretch: false,
        meditate: true,
        steps: true,
      },
      designs: ['bed-cozy'],
      // Twelve Monday-first weeks ending this week; summaries never leave the server.
      heatmap: {
        from: '2026-10-05',
        today: '2026-12-21',
        days: [
          { date: '2026-10-05', count: 1 },
          { date: '2026-12-20', count: 3 },
        ],
      },
    });
    expect(records.overview).toHaveBeenCalledWith(friend);
    expect(db.mealRecord.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ userId: { in: [friend] } }) }),
    );
  });

  it("shows today's neighbours with what they did as counts and who already asked", async () => {
    db.$queryRaw.mockResolvedValue([{ userId: stranger }, { userId: friend }]);
    db.userProfile.findMany.mockResolvedValue([
      { userId: friend, nickname: '건강친구', avatar, dailyRecordTarget: 4 },
      { userId: stranger, nickname: '이웃', avatar, dailyRecordTarget: 2 },
    ]);
    db.sleepRecord.findMany.mockResolvedValue([{ userId: stranger }]);
    db.friendship.findMany.mockResolvedValue([{ requesterId: me, addresseeId: friend }]);

    await http().get('/api/friends/village').expect(401);
    const { body } = (await session(http().get('/api/friends/village')).expect(200)) as {
      body: unknown;
    };
    expect(body).toEqual({
      town: 0,
      towns: 1,
      villagers: [
        { nickname: '이웃', avatar, dailyRecordTarget: 2, doneToday: 1, request: null },
        { nickname: '건강친구', avatar, dailyRecordTarget: 4, doneToday: 0, request: 'sent' },
      ],
    });
  });

  it('splits the neighbours of the day into towns of six', async () => {
    const id = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
    const everyone = Array.from({ length: 8 }, (_, i) => id(i));
    db.$queryRaw.mockResolvedValue(everyone.map((userId) => ({ userId })));
    db.userProfile.findMany.mockResolvedValue(
      everyone.map((userId, i) => ({
        userId,
        nickname: `이웃${i}`,
        avatar,
        dailyRecordTarget: 4,
      })),
    );
    const visit = async (town: string) => {
      const { body } = (await session(http().get(`/api/friends/village?town=${town}`)).expect(
        200,
      )) as { body: { town: number; towns: number; villagers: { nickname: string }[] } };
      return [body.town, body.towns, body.villagers.map(({ nickname }) => nickname).join()];
    };
    expect(await visit('0')).toEqual([0, 2, '이웃0,이웃1,이웃2,이웃3,이웃4,이웃5']);
    expect(await visit('1')).toEqual([1, 2, '이웃6,이웃7']);
    // A town that is gone leads back to the first one.
    expect((await visit('9'))[0]).toBe(0);
  });

  it("opens a neighbour's room only while they are in today's village", async () => {
    records.overview.mockResolvedValue({ today: '2026-12-21', days: [] });
    const visit = () =>
      session(http().get(`/api/friends/village/${encodeURIComponent('건강친구')}/room`));
    db.$queryRaw.mockResolvedValue([{ userId: stranger }]);
    await visit().expect(404);
    expect(records.overview).not.toHaveBeenCalled();
    db.$queryRaw.mockResolvedValue([{ userId: friend }]);
    const { body } = (await visit().expect(200)) as { body: { nickname: string } };
    expect(body.nickname).toBe('건강친구');
    // Accepting their request takes them out of the village, but the door stays open.
    db.$queryRaw.mockResolvedValue([]);
    db.friendship.findFirst.mockResolvedValue({ id: requestId });
    await visit().expect(200);
  });
});
