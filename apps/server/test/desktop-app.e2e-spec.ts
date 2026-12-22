import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Server } from 'node:http';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';
import { koreanDay } from '../src/common/korean-day.js';
import { configureApp } from '../src/config/configure-app.js';
import { AuthService, hashToken } from '../src/modules/auth/auth.service.js';
import { pkceChallenge } from '../src/modules/desktop-app/desktop-app.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const origin = 'http://localhost:3000';
const sessionToken = 'a'.repeat(43);
const csrfToken = 'b'.repeat(43);
const widgetToken = 'w'.repeat(43);
const verifier = 'v'.repeat(43);
const userId = 'session-user';
const deviceId = '1c7e5a2b-9d4f-4b8e-8a61-3f2d6c9e0a77';

type Fn = (args: unknown) => Promise<unknown>;
let pairing: { codeHash: string; userId: string; challenge: string | null; expiresAt: Date } | null;
const pairingCodes = {
  deleteMany: jest.fn<Fn>(),
  upsert: jest.fn<Fn>().mockResolvedValue({}),
  findUnique: jest.fn<Fn>(),
};
const desktopDevices = {
  findUnique: jest.fn<Fn>(),
  upsert: jest.fn<Fn>().mockResolvedValue({}),
  deleteMany: jest.fn<Fn>().mockResolvedValue({ count: 1 }),
  updateMany: jest.fn<Fn>().mockResolvedValue({ count: 1 }),
};
const conditions = {
  findUnique: jest.fn<Fn>().mockResolvedValue(null),
  upsert: jest.fn<Fn>().mockResolvedValue({}),
};
const sessions = {
  updateMany: jest.fn<Fn>().mockResolvedValue({ count: 0 }),
  groupBy: jest.fn<Fn>().mockResolvedValue([]),
  findFirst: jest.fn<Fn>().mockResolvedValue(null),
};
const client = {
  desktopPairingCode: pairingCodes,
  desktopDevice: desktopDevices,
  conditionRecord: conditions,
  activitySession: sessions,
  $transaction: jest.fn((work: unknown) =>
    typeof work === 'function'
      ? (work as (tx: unknown) => Promise<unknown>)(client)
      : Promise.all(work as Promise<unknown>[]),
  ),
};

describe('Desktop widget API', () => {
  let app: INestApplication<Server>;
  const http = () => request(app.getHttpServer());
  const widget = (test: request.Test) => test.set('Authorization', `Bearer ${widgetToken}`);
  const browser = (test: request.Test) =>
    test.set('Cookie', `commit_health_session=${sessionToken}`).set('Origin', origin);
  const browserWrite = (test: request.Test) => browser(test).set('X-CSRF-Token', csrfToken);
  const issue = (body: object = {}) =>
    browserWrite(http().post('/api/desktop/pairing-code')).send(body);
  const pair = (body: object) =>
    http()
      .post('/api/desktop/auth/pair')
      .send({ deviceName: 'Windows PC', ...body });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService({ NODE_ENV: 'test', CORS_ORIGIN: origin, FRONTEND_URL: origin }))
      .overrideProvider(PrismaService)
      .useValue({ client })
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
    pairing = null;
    pairingCodes.findUnique.mockImplementation((args) => {
      const { codeHash } = (args as { where: { codeHash: string } }).where;
      return Promise.resolve(pairing?.codeHash === codeHash ? pairing : null);
    });
    pairingCodes.deleteMany.mockResolvedValue({ count: 1 });
    desktopDevices.findUnique.mockImplementation((args) => {
      const where = (args as { where: { tokenHash?: string } }).where;
      return Promise.resolve(
        where.tokenHash === hashToken(widgetToken) ? { id: deviceId, userId } : null,
      );
    });
    conditions.findUnique.mockResolvedValue(null);
  });
  afterAll(() => app?.close());

  async function issuedCode(body: object = {}) {
    const response = (await issue(body).expect(201)).body as { code: string; expiresAt: string };
    const stored = pairingCodes.upsert.mock.calls[0][0] as {
      create: { codeHash: string; challenge: string | null; expiresAt: Date };
    };
    pairing = { userId, ...stored.create };
    return response.code;
  }

  describe('pairing', () => {
    it('issues a code only to a signed-in browser with CSRF', async () => {
      await http().post('/api/desktop/pairing-code').expect(401);
      await browser(http().post('/api/desktop/pairing-code')).expect(403);
      const code = await issuedCode();
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
      // Only the hash is stored, one code per account.
      expect(pairingCodes.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId },
          create: expect.objectContaining({ codeHash: hashToken(code.replace('-', '')) }),
        }),
      );
    });

    it('exchanges a typed code once for a widget token', async () => {
      const code = await issuedCode();
      const body = (await pair({ code: ` ${code.toLowerCase()} ` }).expect(201)).body as {
        token: string;
      };
      expect(body.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(pairingCodes.deleteMany).toHaveBeenCalledWith({
        where: { codeHash: pairing?.codeHash },
      });
      expect(desktopDevices.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId },
          update: expect.objectContaining({ tokenHash: hashToken(body.token) }),
        }),
      );

      pairingCodes.deleteMany.mockResolvedValue({ count: 0 });
      await pair({ code }).expect(400);
    });

    it('rejects unknown, malformed and expired codes', async () => {
      await pair({ code: 'ABCD-EFGH' }).expect(400);
      await pair({ code: '0000-0000' }).expect(400);
      const code = await issuedCode();
      if (pairing) pairing.expiresAt = new Date(Date.now() - 1);
      await pair({ code }).expect(400);
      expect(desktopDevices.upsert).not.toHaveBeenCalled();
    });

    it('binds a browser hand-off code to the widget verifier', async () => {
      const code = await issuedCode({ challenge: pkceChallenge(verifier) });
      await pair({ code }).expect(400);
      await pair({ code, verifier: 'x'.repeat(43) }).expect(400);
      expect(desktopDevices.upsert).not.toHaveBeenCalled();
      await pair({ code, verifier }).expect(201);
    });

    it('refuses a settings-page code handed to a widget waiting on a browser hand-off', async () => {
      const code = await issuedCode();
      await pair({ code, verifier }).expect(400);
      expect(desktopDevices.upsert).not.toHaveBeenCalled();
      await pair({ code }).expect(201);
    });
  });

  describe('widget routes', () => {
    it('require the widget token and do not accept the browser session', async () => {
      await http().get('/api/desktop/condition').expect(401);
      await browser(http().get('/api/desktop/condition')).expect(401);
      await widget(http().get('/api/desktop/device')).expect(401);
    });

    it("saves today's score with a trimmed note", async () => {
      const today = koreanDay(new Date()).recordDate;
      await widget(http().put('/api/desktop/condition'))
        .send({ score: 72, note: '  집중 잘 됨 ' })
        .expect(200);
      expect(conditions.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId_recordDate: { userId, recordDate: new Date(today) } },
          create: expect.objectContaining({ score: 72, note: '집중 잘 됨' }),
          update: { score: 72, note: '집중 잘 됨' },
        }),
      );
      expect(desktopDevices.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: deviceId } }),
      );
    });

    it('validates the score and note length', async () => {
      await widget(http().put('/api/desktop/condition')).send({ score: 101 }).expect(400);
      await widget(http().put('/api/desktop/condition'))
        .send({ score: 50, note: '가'.repeat(61) })
        .expect(400);
      expect(conditions.upsert).not.toHaveBeenCalled();
    });

    it("returns today's condition with its note", async () => {
      conditions.findUnique.mockResolvedValue({
        score: 40,
        note: '피곤',
        updatedAt: new Date('2026-12-22T01:00:00Z'),
      });
      const body = (await widget(http().get('/api/desktop/condition')).expect(200)).body as {
        condition: unknown;
      };
      expect(body.condition).toEqual({
        score: 40,
        note: '피곤',
        updatedAt: '2026-12-22T01:00:00.000Z',
      });
    });
  });

  it('lets the website see and disconnect the widget', async () => {
    desktopDevices.findUnique.mockResolvedValue({
      name: 'Windows PC',
      createdAt: new Date('2026-12-20T00:00:00Z'),
      lastSeenAt: new Date('2026-12-22T00:00:00Z'),
    });
    const body = (await browser(http().get('/api/desktop/device')).expect(200)).body as {
      device: { name: string };
    };
    expect(body.device.name).toBe('Windows PC');
    await browser(http().delete('/api/desktop/device')).expect(403);
    await browserWrite(http().delete('/api/desktop/device')).expect(204);
    expect(desktopDevices.deleteMany).toHaveBeenCalledWith({ where: { userId } });
  });
});
