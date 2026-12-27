import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Server } from 'node:http';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/config/configure-app.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const origin = 'http://localhost:3000';
const sessionToken = 'a'.repeat(43);
const csrfToken = 'b'.repeat(43);
const userId = 'session-user';

const avatar = {
  hair: 'male-a',
  hcol: '0',
  eye: 'round-m',
  mouth: 'male-a',
  nose: 'none',
  beard: 'none',
  skin: '1',
  body: 'male-a',
  top: '1',
  bot: '1',
  prop: 'none',
};
const input = {
  nickname: '건강한커밋러',
  ageGroup: 'TEEN',
  dailyRecordTarget: 4,
  sleepGoalMinutes: 450,
  caffeineLimitMg: 125,
  stretchingPerWeek: 3,
  meditationPerWeek: 3,
  stepsGoal: 8_000,
  avatar,
};
const stored = {
  userId,
  ...input,
  showInVillage: true,
  createdAt: new Date('2026-12-02T00:00:00.000Z'),
  updatedAt: new Date('2026-12-02T00:00:00.000Z'),
};

type Fn = (args: unknown) => Promise<unknown>;
const profiles = {
  findUnique: jest.fn<Fn>().mockResolvedValue(null),
  upsert: jest.fn<Fn>().mockResolvedValue(stored),
  updateMany: jest.fn<Fn>().mockResolvedValue({ count: 1 }),
};

describe('User profile', () => {
  let app: INestApplication<Server>;
  const http = () => request(app.getHttpServer());
  const session = (test: request.Test) =>
    test.set('Cookie', `commit_health_session=${sessionToken}`).set('Origin', origin);
  const save = (body: unknown) =>
    session(http().put('/api/profile'))
      .set('X-CSRF-Token', csrfToken)
      .send(body as object);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService({ NODE_ENV: 'test', CORS_ORIGIN: origin, FRONTEND_URL: origin }))
      .overrideProvider(PrismaService)
      .useValue({ client: { userProfile: profiles } })
      .overrideProvider(AuthService)
      .useValue({
        resolveSession: (token?: string) =>
          token === sessionToken ? { user: { id: userId }, csrfToken } : null,
      })
      .compile();
    app = moduleRef.createNestApplication<INestApplication<Server>>();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    profiles.findUnique.mockResolvedValue(null);
    profiles.upsert.mockResolvedValue(stored);
  });
  afterAll(() => app?.close());

  it('reports a missing profile as onboarding not done', async () => {
    const { body } = (await session(http().get('/api/profile')).expect(200)) as {
      body: unknown;
    };
    expect(body).toEqual({ profile: null });
    expect(profiles.findUnique).toHaveBeenCalledWith({ where: { userId } });
  });

  it('returns the saved profile for the session user', async () => {
    profiles.findUnique.mockResolvedValue(stored);
    const { body } = (await session(http().get('/api/profile')).expect(200)) as {
      body: unknown;
    };
    expect(body).toEqual({
      profile: {
        nickname: input.nickname,
        ageGroup: 'TEEN',
        goals: {
          dailyRecordTarget: 4,
          sleepGoalMinutes: 450,
          caffeineLimitMg: 125,
          stretchingPerWeek: 3,
          meditationPerWeek: 3,
          stepsGoal: 8_000,
        },
        avatar,
        showInVillage: true,
        createdAt: '2026-12-02T00:00:00.000Z',
      },
    });
  });

  it('saves the profile for the session user only', async () => {
    await save(input).expect(200);
    expect(profiles.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId },
        create: expect.objectContaining({ userId, nickname: input.nickname, avatar }),
      }),
    );
  });

  it('shows or hides the user in the village without touching the rest', async () => {
    const show = (body: object) =>
      session(http().put('/api/profile/village')).set('X-CSRF-Token', csrfToken).send(body);
    const { body } = (await show({ visible: false }).expect(200)) as { body: unknown };
    expect(body).toEqual({ showInVillage: false });
    expect(profiles.updateMany).toHaveBeenCalledWith({
      where: { userId },
      data: { showInVillage: false },
    });
    await show({}).expect(400);
    await session(http().put('/api/profile/village')).send({ visible: true }).expect(403);
    profiles.updateMany.mockResolvedValueOnce({ count: 0 });
    await show({ visible: true }).expect(404);
  });

  it('requires a session and CSRF', async () => {
    await http().get('/api/profile').expect(401);
    await session(http().put('/api/profile')).send(input).expect(403);
    expect(profiles.upsert).not.toHaveBeenCalled();
  });

  it('reports a taken nickname as a conflict', async () => {
    profiles.upsert.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const { body } = (await save(input).expect(409)) as { body: { message: string } };
    expect(body.message).toBe('이미 사용 중인 닉네임이에요.');
  });

  it('saves when a first save sent twice collides with itself', async () => {
    profiles.upsert.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await save(input).expect(200);
    expect(profiles.upsert).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a one-letter nickname', { nickname: '건' }],
    ['an 11-letter nickname', { nickname: '가'.repeat(11) }],
    ['symbols in the nickname', { nickname: '건강!' }],
    ['an unknown age group', { ageGroup: 'CHILD' }],
    ['an unsupported daily target', { dailyRecordTarget: 3 }],
    ['sleep goal off the 30-minute grid', { sleepGoalMinutes: 455 }],
    ['sleep goal out of range', { sleepGoalMinutes: 900 }],
    ['negative caffeine limit', { caffeineLimitMg: -1 }],
    ['more than daily weekly sessions', { stretchingPerWeek: 8 }],
    ['steps goal off the 500-step grid', { stepsGoal: 8_100 }],
    ['an unknown hair style', { avatar: { ...avatar, hair: 'mohawk' } }],
    ['an unknown avatar part', { avatar: { ...avatar, hat: 'cap' } }],
    ['a missing avatar part', { avatar: { ...avatar, prop: undefined } }],
    ['no avatar', { avatar: undefined }],
  ])('rejects %s', async (_name, change) => {
    await save({ ...input, ...change }).expect(400);
    expect(profiles.upsert).not.toHaveBeenCalled();
  });
});
