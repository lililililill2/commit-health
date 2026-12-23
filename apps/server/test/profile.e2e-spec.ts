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
  head: 'none',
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
  createdAt: new Date('2026-12-02T00:00:00.000Z'),
  updatedAt: new Date('2026-12-02T00:00:00.000Z'),
};

type Fn = (args: unknown) => Promise<unknown>;
const profiles = {
  findUnique: jest.fn<Fn>().mockResolvedValue(null),
  upsert: jest.fn<Fn>().mockResolvedValue(stored),
};
const purchases = { findFirst: jest.fn<Fn>() };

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
      .useValue({ client: { userProfile: profiles, shopPurchase: purchases } })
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
    purchases.findFirst.mockResolvedValue(null);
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

  it('saves a shop prop only for a user who bought it', async () => {
    const wearing = { ...avatar, prop: 'glasses', head: 'santa-hat' };
    await save({ ...input, avatar: wearing }).expect(403);
    expect(profiles.upsert).not.toHaveBeenCalled();
    expect(purchases.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId, itemId: 'santa-hat' } }),
    );

    purchases.findFirst.mockResolvedValue({ itemId: 'santa-hat' });
    await save({ ...input, avatar: wearing }).expect(200);
    expect(profiles.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: expect.objectContaining({ avatar: wearing }) }),
    );
  });

  it('reads characters saved before head props had their own part', async () => {
    const old: Partial<typeof avatar> = { ...avatar };
    delete old.head;
    const read = async (saved: unknown) => {
      profiles.findUnique.mockResolvedValue({ ...stored, avatar: saved });
      const { body } = (await session(http().get('/api/profile')).expect(200)) as {
        body: { profile: { avatar: unknown } };
      };
      return body.profile.avatar;
    };
    expect(await read({ ...old, prop: 'glasses' })).toEqual({ ...avatar, prop: 'glasses' });
    expect(await read({ ...old, prop: 'santa-hat' })).toEqual({ ...avatar, head: 'santa-hat' });

    await save({ ...input, avatar: old }).expect(200);
    expect(profiles.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: expect.objectContaining({ avatar }) }),
    );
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
    ['an unknown head prop', { avatar: { ...avatar, head: 'top-hat' } }],
    ['an unknown prop', { avatar: { ...avatar, prop: 'top-hat' } }],
    ['an unknown avatar part', { avatar: { ...avatar, hat: 'cap' } }],
    ['a missing avatar part', { avatar: { ...avatar, prop: undefined } }],
    ['no avatar', { avatar: undefined }],
  ])('rejects %s', async (_name, change) => {
    await save({ ...input, ...change }).expect(400);
    expect(profiles.upsert).not.toHaveBeenCalled();
  });
});
