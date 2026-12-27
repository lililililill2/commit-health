import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import type { Server } from 'node:http';
import request from 'supertest';

import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/config/configure-app.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const origin = 'http://localhost:3000';
const sessionToken = 'a'.repeat(43);
const csrfToken = 'b'.repeat(43);
const me = '11111111-1111-4111-8111-111111111111';
const purgeAt = '2027-01-23T03:00:00.000Z';

const requestDeletion = jest.fn<(userId: string) => Promise<{ purgeAt: string }>>();

describe('Account deletion', () => {
  let app: INestApplication<Server>;
  const http = () => request(app.getHttpServer());
  const remove = () =>
    http()
      .delete('/api/auth/account')
      .set('Cookie', `commit_health_session=${sessionToken}`)
      .set('Origin', origin);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ConfigService)
      .useValue(new ConfigService({ NODE_ENV: 'test', CORS_ORIGIN: origin, FRONTEND_URL: origin }))
      .overrideProvider(PrismaService)
      .useValue({ client: {} })
      .overrideProvider(AuthService)
      .useValue({
        resolveSession: (token?: string) =>
          token === sessionToken ? { tokenHash: 'hash', user: { id: me }, csrfToken } : null,
        requestDeletion,
      })
      .compile();
    app = moduleRef.createNestApplication<INestApplication<Server>>();
    configureApp(app);
    await app.init();
  });

  beforeEach(() => {
    requestDeletion.mockReset().mockResolvedValue({ purgeAt });
  });

  afterAll(async () => {
    await app.close();
  });

  it('marks the signed-in account, signs it out and says when it is erased', async () => {
    const response = await remove().set('X-CSRF-Token', csrfToken).expect(200);
    expect(response.body).toEqual({ purgeAt });
    expect(requestDeletion).toHaveBeenCalledWith(me);
    expect(response.headers['cache-control']).toBe('no-store');
    const cookies = ([] as string[]).concat(response.headers['set-cookie'] ?? []);
    expect(cookies.some((cookie) => /^commit_health_session=;/.test(cookie))).toBe(true);
  });

  it('needs a session and a CSRF token', async () => {
    await http().delete('/api/auth/account').set('Origin', origin).expect(401);
    await remove().expect(403);
    await remove().set('X-CSRF-Token', 'c'.repeat(43)).expect(403);
    await remove().set('Origin', 'https://evil.example').set('X-CSRF-Token', csrfToken).expect(403);
    expect(requestDeletion).not.toHaveBeenCalled();
  });
});
