import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import type { PrismaService } from '../../prisma/prisma.service.js';
import { CalorieEstimateService, foodKey, parseEstimate } from './calorie-estimate.service.js';

type Row = { key: string; name: string; kcal: number; serving: string };

const answer = (text: string) =>
  Response.json({ candidates: [{ content: { parts: [{ text }] } }] });

/** A stand-in for the FoodCalorie table. */
function table(initial: Row[] = []) {
  const rows = new Map(initial.map((row) => [row.key, row]));
  const prisma = {
    client: {
      foodCalorie: {
        findUnique: ({ where }: { where: { key: string } }) =>
          Promise.resolve(rows.get(where.key) ?? null),
        createMany: ({ data }: { data: Row[] }) => {
          for (const row of data) if (!rows.has(row.key)) rows.set(row.key, row);
          return Promise.resolve({ count: data.length });
        },
      },
    },
  } as unknown as PrismaService;
  return { rows, prisma };
}

const service = (config: Record<string, string>, prisma = table().prisma) =>
  new CalorieEstimateService(new ConfigService(config), prisma);

describe('calorie estimate', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reads the JSON answer and rejects unknown or impossible values', () => {
    expect(
      parseEstimate('```json\n{"found":true,"kcal":452.4,"serving":"1인분 (약 400g)"}\n```'),
    ).toEqual({ kcal: 452, serving: '1인분 (약 400g)' });
    expect(parseEstimate('{"found":true,"kcal":"120"}')).toEqual({ kcal: 120, serving: '1인분' });
    expect(parseEstimate('{"found":false}')).toBeNull();
    expect(parseEstimate('{"found":true,"kcal":-3}')).toBeNull();
    expect(parseEstimate('{"found":true,"kcal":99999}')).toBeNull();
    expect(parseEstimate('모르겠어요')).toBeNull();
  });

  it('treats spacing and case as the same food', () => {
    expect(foodKey(' 김치 찌개 ')).toBe(foodKey('김치찌개'));
    expect(foodKey('Big Mac')).toBe('bigmac');
  });

  it('answers a stored food without a key or a network call', async () => {
    const network = jest.spyOn(globalThis, 'fetch');
    const { prisma } = table([{ key: '라면', name: '라면', kcal: 500, serving: '1봉지' }]);
    await expect(service({}, prisma).estimate('user', ' 라 면')).resolves.toEqual({
      name: '라 면',
      kcal: 500,
      serving: '1봉지',
    });
    expect(network).not.toHaveBeenCalled();
  });

  it('is unavailable for a new food without a key and never calls out', async () => {
    const network = jest.spyOn(globalThis, 'fetch');
    await expect(service({}).estimate('user', '김밥')).rejects.toMatchObject({ status: 503 });
    expect(network).not.toHaveBeenCalled();
  });

  it('asks once, stores only found answers, and maps failures', async () => {
    const network = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(answer('{"found":true,"kcal":480,"serving":"1줄"}'))
      .mockResolvedValueOnce(answer('{"found":false}'))
      .mockResolvedValueOnce(new Response('', { status: 500 }));
    const { rows, prisma } = table();
    const lookup = service({ GEMINI_API_KEY: 'test-key' }, prisma);

    await expect(lookup.estimate('user', '김밥')).resolves.toEqual({
      name: '김밥',
      kcal: 480,
      serving: '1줄',
    });
    await expect(lookup.estimate('other', '김 밥')).resolves.toMatchObject({ kcal: 480 });
    expect(network).toHaveBeenCalledTimes(1);
    const [url, init] = network.mock.calls[0] ?? [];
    expect(url as string).not.toContain('test-key');
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');

    await expect(lookup.estimate('user', '돌멩이')).rejects.toMatchObject({ status: 404 });
    await expect(lookup.estimate('user', '라면')).rejects.toMatchObject({ status: 503 });
    expect([...rows.keys()]).toEqual(['김밥']);
  });

  it('caps requests per user', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(answer('{"found":false}')));
    const lookup = service({ GEMINI_API_KEY: 'test-key' });
    for (let index = 0; index < 10; index += 1)
      await expect(lookup.estimate('user', `음식${index}`)).rejects.toMatchObject({ status: 404 });
    await expect(lookup.estimate('user', '하나 더')).rejects.toMatchObject({ status: 429 });
    await expect(lookup.estimate('other', '하나 더')).rejects.toMatchObject({ status: 404 });
  });

  it('caps one user per day well below the site cap', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(answer('{"found":false}')));
    let now = Date.parse('2026-12-22T03:00:00Z');
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const lookup = service({ GEMINI_API_KEY: 'test-key' });
    for (let index = 0; index < 30; index += 1) {
      // Spread out so only the daily cap, not the per-minute one, can stop it.
      now += 61_000;
      await expect(lookup.estimate('user', `음식${index}`)).rejects.toMatchObject({ status: 404 });
    }
    now += 61_000;
    await expect(lookup.estimate('user', '하나 더')).rejects.toMatchObject({ status: 429 });
    await expect(lookup.estimate('other', '하나 더')).rejects.toMatchObject({ status: 404 });
  });

  it('quietly stops after the site-wide daily cap', async () => {
    const network = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(answer('{"found":false}')));
    const lookup = service({ GEMINI_API_KEY: 'test-key' });
    for (let index = 0; index < 300; index += 1)
      await expect(lookup.estimate(`user${index}`, '음식')).rejects.toMatchObject({ status: 404 });
    await expect(lookup.estimate('new user', '음식')).rejects.toMatchObject({ status: 503 });
    expect(network).toHaveBeenCalledTimes(300);
  });
});
