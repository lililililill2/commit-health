import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Server } from 'node:http';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/config/configure-app.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { ActivityClock } from '../src/modules/activity/activity-clock.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const origin = 'http://localhost:3000';
const id = 'f4f628e2-8bee-4adb-9cf2-7a83224af879';
const owner = 'owner';
const sessionPath = `/api/activity/sessions/${id}`;
const path = `${sessionPath}/stretching-complete`;
const meditationPath = `${sessionPath}/meditation-complete`;
const upperBodyPath = `${sessionPath}/upper-body-stretch-complete`;
const good = { leftMs: 10_000, rightMs: 10_000 };
const csrfToken = 'c'.repeat(43);
const start = Date.parse('2026-11-23T11:00:00.000Z');
let now: Date;
let lastSeenAt: Date;
let completed: boolean;
let durationSeconds: number;
let kind:
  | 'SHOULDER_CROSS_BODY'
  | 'UPPER_BODY_STRETCH'
  | 'NECK_STRETCH'
  | 'ARMS_FORWARD_STRETCH'
  | 'MEDITATION';

const sessions = {
  create: jest.fn(({ data }: { data: { kind: typeof kind; startedAt: Date } }) => ({
    ...data,
    id,
    status: 'RUNNING',
    durationSeconds: 0,
  })),
  findFirst: jest.fn(({ where }: { where: { id?: string; userId: string } }) => {
    if (where.id !== id || where.userId !== owner) return null;
    return {
      id,
      userId: owner,
      kind,
      status: completed ? 'COMPLETED' : 'RUNNING',
      recordDate: new Date('2026-11-23'),
      startedAt: new Date(start),
      lastSeenAt,
    };
  }),
  updateMany: jest.fn(
    ({
      where,
      data,
    }: {
      where: { id?: string; userId: string };
      data: { status: string; durationSeconds?: number };
    }) => {
      if (where.id !== id || where.userId !== owner || completed) return { count: 0 };
      if (data.status === 'COMPLETED') {
        completed = true;
        durationSeconds = data.durationSeconds ?? 0;
      }
      return { count: 1 };
    },
  ),
  groupBy: jest.fn(() =>
    completed ? [{ kind, _count: { _all: 1 }, _sum: { durationSeconds } }] : [],
  ),
};
const transaction = { activitySession: sessions, $queryRaw: () => [] };

describe('Guided activity completion', () => {
  let app: INestApplication<Server>;
  const client = () => request(app.getHttpServer());
  const authenticate = (test: request.Test, user = 'a') =>
    test.set('Origin', origin).set('Cookie', `commit_health_session=${user.repeat(43)}`);
  const write = (test: request.Test, user = 'a') =>
    authenticate(test, user).set('X-CSRF-Token', csrfToken);

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService({ NODE_ENV: 'test', CORS_ORIGIN: origin, FRONTEND_URL: origin }))
      .overrideProvider(PrismaService)
      .useValue({
        client: {
          activitySession: sessions,
          conditionRecord: { findUnique: () => null },
          $transaction: (work: (tx: typeof transaction) => unknown) => work(transaction),
        },
      })
      .overrideProvider(ActivityClock)
      .useValue({ now: () => now })
      .overrideProvider(AuthService)
      .useValue({
        resolveSession: (token?: string) =>
          token === 'a'.repeat(43)
            ? { user: { id: owner }, csrfToken }
            : token === 'b'.repeat(43)
              ? { user: { id: 'other' }, csrfToken }
              : null,
      })
      .compile();
    app = module.createNestApplication<INestApplication<Server>>();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    now = new Date(start + 22_000);
    lastSeenAt = new Date(start + 18_000);
    completed = false;
    durationSeconds = 0;
    kind = 'SHOULDER_CROSS_BODY';
    jest.clearAllMocks();
  });

  afterAll(() => app?.close());

  it('accepts the shoulder stretching kind and creates an owned running session', async () => {
    const response = await write(client().post('/api/activity/sessions'))
      .send({ kind: 'shoulder-cross-body' })
      .expect(201);
    const body: unknown = response.body;
    expect(body).toMatchObject({ id, kind: 'shoulder-cross-body', status: 'running' });
    expect(sessions.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: owner, kind: 'SHOULDER_CROSS_BODY' }),
      }),
    );
  });

  it('rejects the retired focus activity', async () => {
    await write(client().post('/api/activity/sessions')).send({ kind: 'focus' }).expect(400);
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('requires a valid session, CSRF, and ownership', async () => {
    await client().post(path).send(good).expect(401);
    await authenticate(client().post(path)).send(good).expect(403);
    await write(client().post(path), 'b').send(good).expect(404);
    expect(completed).toBe(false);
  });

  it('rejects short evidence, early completion, and the wrong completion route or activity', async () => {
    await write(client().post(path)).send({ leftMs: 9_999, rightMs: 10_000 }).expect(400);
    await write(client().post(path)).send({ leftMs: 10_000 }).expect(400);
    await write(client().post(`/api/activity/sessions/${id}/complete`))
      .send({})
      .expect(404);
    now = new Date(start + 19_999);
    await write(client().post(path)).send(good).expect(400);
    kind = 'MEDITATION';
    await write(client().post(path)).send(good).expect(400);
    expect(completed).toBe(false);
  });

  it('expires a stopped session instead of saving it', async () => {
    now = new Date(start + 33_001);
    await write(client().post(path)).send(good).expect(409);
    expect(sessions.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'FAILED' }) }),
    );
  });

  it('stores 20 seconds once and returns the day summary when completion is repeated', async () => {
    const responses = await Promise.all([
      write(client().post(path)).send(good).expect(201),
      write(client().post(path)).send(good).expect(201),
    ]);
    for (const response of responses) {
      const body: unknown = response.body;
      expect(body).toMatchObject({ stretching: { count: 1, seconds: 20 } });
    }
    const stored = sessions.updateMany.mock.results.filter(
      (result) => result.type === 'return' && result.value.count === 1,
    );
    expect(stored).toHaveLength(1);
    expect(sessions.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'COMPLETED', durationSeconds: 20 }),
      }),
    );
  });

  describe('Upper body stretch', () => {
    const evidence = { ...good, overheadMs: 10_000 };

    beforeEach(() => {
      kind = 'UPPER_BODY_STRETCH';
      now = new Date(start + 32_000);
      lastSeenAt = new Date(start + 28_000);
    });

    it('starts a session of its own kind', async () => {
      const response = await write(client().post('/api/activity/sessions'))
        .send({ kind: 'upper-body-stretch' })
        .expect(201);
      const body: unknown = response.body;
      expect(body).toMatchObject({ kind: 'upper-body-stretch', status: 'running' });
    });

    it('requires all three poses, 30 seconds, and its own endpoint', async () => {
      await write(client().post(upperBodyPath)).send(good).expect(400);
      await write(client().post(upperBodyPath))
        .send({ ...evidence, overheadMs: 9_999 })
        .expect(400);
      await write(client().post(path)).send(good).expect(400);
      now = new Date(start + 29_999);
      await write(client().post(upperBodyPath)).send(evidence).expect(400);
      kind = 'SHOULDER_CROSS_BODY';
      await write(client().post(upperBodyPath)).send(evidence).expect(400);
      expect(completed).toBe(false);
    });

    it('stores 30 seconds as a stretching record', async () => {
      await write(client().post(upperBodyPath), 'b').send(evidence).expect(404);
      const response = await write(client().post(upperBodyPath)).send(evidence).expect(201);
      const body: unknown = response.body;
      expect(body).toMatchObject({
        stretching: { count: 1, seconds: 30 },
        meditation: { count: 0, seconds: 0 },
      });
    });
  });

  describe.each([
    {
      name: 'neck-stretch',
      stored: 'NECK_STRETCH' as const,
      evidence: good,
      short: { ...good, rightMs: 9_999 },
      seconds: 20,
    },
    {
      name: 'arms-forward-stretch',
      stored: 'ARMS_FORWARD_STRETCH' as const,
      evidence: { forwardMs: 10_000 },
      short: { forwardMs: 9_999 },
      seconds: 10,
    },
  ])('$name', ({ name, stored, evidence, short, seconds }) => {
    const completePath = `${sessionPath}/${name}-complete`;

    beforeEach(() => {
      kind = stored;
      now = new Date(start + (seconds + 2) * 1_000);
      lastSeenAt = new Date(start + (seconds - 2) * 1_000);
    });

    it('starts a session of its own kind', async () => {
      const response = await write(client().post('/api/activity/sessions'))
        .send({ kind: name })
        .expect(201);
      const body: unknown = response.body;
      expect(body).toMatchObject({ kind: name, status: 'running' });
      expect(sessions.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ kind: stored }) }),
      );
    });

    it('requires auth, CSRF, every pose, enough time, and its own endpoint', async () => {
      await client().post(completePath).send(evidence).expect(401);
      await authenticate(client().post(completePath)).send(evidence).expect(403);
      await write(client().post(completePath)).send({}).expect(400);
      await write(client().post(completePath)).send(short).expect(400);
      await write(client().post(path)).send(good).expect(400);
      now = new Date(start + seconds * 1_000 - 1);
      await write(client().post(completePath)).send(evidence).expect(400);
      kind = 'SHOULDER_CROSS_BODY';
      await write(client().post(completePath)).send(evidence).expect(400);
      expect(completed).toBe(false);
    });

    it('stores its length as a stretching record for the owner', async () => {
      await write(client().post(completePath), 'b').send(evidence).expect(404);
      const response = await write(client().post(completePath)).send(evidence).expect(201);
      const body: unknown = response.body;
      expect(body).toMatchObject({
        stretching: { count: 1, seconds },
        meditation: { count: 0, seconds: 0 },
      });
    });
  });

  describe('Meditation', () => {
    const evidence = { playedSeconds: 180 };

    beforeEach(() => {
      kind = 'MEDITATION';
      now = new Date(start + 180_000);
      lastSeenAt = new Date(start + 176_000);
    });

    it('requires auth, CSRF, ownership, and the meditation endpoint', async () => {
      await client().post(meditationPath).send(evidence).expect(401);
      await authenticate(client().post(meditationPath)).send(evidence).expect(403);
      await write(client().post(meditationPath), 'b').send(evidence).expect(404);
      await write(client().post(`${sessionPath}/complete`))
        .send({})
        .expect(404);
      expect(completed).toBe(false);
    });

    it('rejects missing, short, or impossible playback time', async () => {
      for (const body of [
        {},
        { playedSeconds: 179 },
        { playedSeconds: 180.5 },
        { playedSeconds: 181 },
      ]) {
        await write(client().post(meditationPath)).send(body).expect(400);
      }
      now = new Date(start + 179_999);
      await write(client().post(meditationPath)).send(evidence).expect(400);
      expect(completed).toBe(false);
    });

    it('records the threshold once and returns the same daily totals on a retry', async () => {
      const responses = await Promise.all([
        write(client().post(meditationPath)).send(evidence).expect(201),
        write(client().post(meditationPath)).send(evidence).expect(201),
      ]);
      for (const response of responses) {
        const body: unknown = response.body;
        expect(body).toMatchObject({ meditation: { count: 1, seconds: 180 } });
      }
      expect(
        sessions.updateMany.mock.results.filter(
          (result) => result.type === 'return' && result.value.count === 1,
        ),
      ).toHaveLength(1);
    });
  });
});
