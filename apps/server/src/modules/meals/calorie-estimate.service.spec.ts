import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { CalorieEstimateService, parseEstimate } from './calorie-estimate.service.js';

const answer = (text: string) =>
  Response.json({ candidates: [{ content: { parts: [{ text }] } }] });

describe('calorie estimate', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reads the JSON answer and rejects unknown or impossible values', () => {
    expect(
      parseEstimate('```json\n{"found":true,"kcal":452.4,"serving":"1인분 (약 400g)"}\n```'),
    ).toEqual({
      kcal: 452,
      serving: '1인분 (약 400g)',
    });
    expect(parseEstimate('{"found":true,"kcal":"120"}')).toEqual({ kcal: 120, serving: '1인분' });
    expect(parseEstimate('{"found":false}')).toBeNull();
    expect(parseEstimate('{"found":true,"kcal":-3}')).toBeNull();
    expect(parseEstimate('{"found":true,"kcal":99999}')).toBeNull();
    expect(parseEstimate('모르겠어요')).toBeNull();
  });

  it('is unavailable without a key and never calls out', async () => {
    const network = jest.spyOn(globalThis, 'fetch');
    const service = new CalorieEstimateService(new ConfigService({}));
    await expect(service.estimate('user', '김밥')).rejects.toMatchObject({ status: 503 });
    expect(network).not.toHaveBeenCalled();
  });

  it('sends the key in a header, caches by name, and maps failures', async () => {
    const network = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(answer('{"found":true,"kcal":480,"serving":"1줄"}'))
      .mockResolvedValueOnce(answer('{"found":false}'))
      .mockResolvedValueOnce(new Response('', { status: 500 }));
    const service = new CalorieEstimateService(new ConfigService({ GEMINI_API_KEY: 'test-key' }));

    await expect(service.estimate('user', '김밥')).resolves.toEqual({
      name: '김밥',
      kcal: 480,
      serving: '1줄',
    });
    await expect(service.estimate('user', ' 김밥')).resolves.toMatchObject({ kcal: 480 });
    expect(network).toHaveBeenCalledTimes(1);
    const [url, init] = network.mock.calls[0] ?? [];
    expect(url as string).not.toContain('test-key');
    expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');

    await expect(service.estimate('user', '돌멩이')).rejects.toMatchObject({ status: 404 });
    await expect(service.estimate('user', '라면')).rejects.toMatchObject({ status: 503 });
  });

  it('caps requests per user', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(answer('{"found":false}')));
    const service = new CalorieEstimateService(new ConfigService({ GEMINI_API_KEY: 'test-key' }));
    for (let index = 0; index < 10; index += 1)
      await expect(service.estimate('user', `음식${index}`)).rejects.toMatchObject({ status: 404 });
    await expect(service.estimate('user', '하나 더')).rejects.toMatchObject({ status: 429 });
    await expect(service.estimate('other', '하나 더')).rejects.toMatchObject({ status: 404 });
  });

  it('quietly stops after the site-wide daily cap', async () => {
    const network = jest
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() => Promise.resolve(answer('{"found":false}')));
    const service = new CalorieEstimateService(new ConfigService({ GEMINI_API_KEY: 'test-key' }));
    for (let index = 0; index < 300; index += 1)
      await expect(service.estimate(`user${index}`, '음식')).rejects.toMatchObject({ status: 404 });
    await expect(service.estimate('new user', '음식')).rejects.toMatchObject({ status: 503 });
    expect(network).toHaveBeenCalledTimes(300);
  });
});
