import {
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { koreanDay } from '../../common/korean-day.js';
import { PrismaService } from '../../prisma/prisma.service.js';

export type CalorieEstimate = { name: string; kcal: number; serving: string };

const USERS_TRACKED = 500;
const WINDOW_MS = 60_000;
const REQUESTS_PER_WINDOW = 10;
/** Well under the site cap, so one account cannot use up everyone's lookups for the day. */
const USER_REQUESTS_PER_DAY = 30;
/** A quiet site-wide cap per Korean day; past it the lookup just looks unavailable. */
const SITE_REQUESTS_PER_DAY = 300;

const prompt = (name: string) =>
  [
    '너는 한국 음식 열량 도우미야. 아래 음식의 일반적인 1인분 열량(kcal)을 검색해서 알려 줘.',
    '브랜드나 크기가 적혀 있으면 그 기준을 따르고, 없으면 한국에서 흔한 1인분 기준으로 해.',
    '음식이 아니거나 알 수 없으면 found를 false로 해.',
    '다른 말 없이 JSON 한 줄로만 답해: {"found":true,"kcal":숫자,"serving":"1인분 (약 300g)"}',
    `음식: ${JSON.stringify(name)}`,
  ].join('\n');

/** Reads the model's one-line JSON answer; anything malformed or out of range counts as not found. */
export function parseEstimate(text: string): Omit<CalorieEstimate, 'name'> | null {
  const json = /\{[^{}]*\}/u.exec(text)?.[0];
  if (!json) return null;
  try {
    const value = JSON.parse(json) as Record<string, unknown>;
    const kcal = typeof value.kcal === 'string' ? Number(value.kcal) : value.kcal;
    if (value.found !== true || typeof kcal !== 'number' || !Number.isFinite(kcal)) return null;
    if (kcal <= 0 || kcal > 5000) return null;
    const serving =
      typeof value.serving === 'string' && value.serving.trim()
        ? value.serving.trim().slice(0, 40)
        : '1인분';
    return { kcal: Math.round(kcal), serving };
  } catch {
    return null;
  }
}

/** Spacing and case do not make a different food: "김치 찌개" and "김치찌개" share one row. */
export const foodKey = (name: string) =>
  name.normalize('NFKC').replace(/\s/gu, '').toLowerCase().slice(0, 120);

/**
 * One serving's energy of a food name. Answers already found are read from the shared
 * FoodCalorie table; only a new name asks Gemini on Vertex AI, grounded in Google Search,
 * and only a found answer is stored.
 */
@Injectable()
export class CalorieEstimateService {
  private readonly recent = new Map<string, number[]>();
  private daily = { day: '', count: 0, users: new Map<string, number>() };

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async estimate(userId: string, name: string): Promise<CalorieEstimate> {
    const db = this.prisma.client.foodCalorie;
    const foodName = name.trim();
    const stored = await db.findUnique({ where: { key: foodKey(foodName) } });
    if (stored) return { name: foodName, kcal: stored.kcal, serving: stored.serving };
    const key = this.config.get<string>('GEMINI_API_KEY')?.trim();
    if (!key) throw new ServiceUnavailableException('칼로리 찾기가 아직 설정되지 않았어요.');
    this.limit(userId);
    const day = koreanDay(new Date()).recordDate;
    if (this.daily.day !== day) this.daily = { day, count: 0, users: new Map() };
    const used = this.daily.users.get(userId) ?? 0;
    if (used >= USER_REQUESTS_PER_DAY)
      throw new HttpException(
        '오늘은 칼로리를 많이 찾았어요. 직접 입력해 주세요.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    if (this.daily.count >= SITE_REQUESTS_PER_DAY)
      throw new ServiceUnavailableException('칼로리를 찾지 못했어요. 잠시 뒤 다시 시도해 주세요.');
    this.daily.count += 1;
    this.daily.users.set(userId, used + 1);

    const model = this.config.get<string>('GEMINI_MODEL')?.trim() || 'gemini-3.5-flash';
    let text = '';
    try {
      const response = await fetch(
        `https://aiplatform.googleapis.com/v1/publishers/google/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(20_000),
          redirect: 'error',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt(foodName) }] }],
            tools: [{ googleSearch: {} }],
            generationConfig: { temperature: 0, thinkingConfig: { thinkingLevel: 'low' } },
          }),
        },
      );
      if (!response.ok) throw new Error('Gemini request failed');
      const body = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: unknown }[] } }[];
      };
      text = (body.candidates?.[0]?.content?.parts ?? [])
        .map((part) => (typeof part.text === 'string' ? part.text : ''))
        .join('');
    } catch {
      throw new ServiceUnavailableException('칼로리를 찾지 못했어요. 잠시 뒤 다시 시도해 주세요.');
    }
    const found = parseEstimate(text);
    if (!found)
      throw new NotFoundException('이 음식의 칼로리를 찾지 못했어요. 직접 입력해 주세요.');
    // Two people asking at once may both reach here; the first row wins and both answers are fine.
    await db.createMany({
      data: [{ key: foodKey(foodName), name: foodName.slice(0, 60), ...found }],
      skipDuplicates: true,
    });
    return { name: foodName, ...found };
  }

  /** A small per-user cap so one account cannot run up the Vertex AI bill. */
  private limit(userId: string) {
    const now = Date.now();
    const times = (this.recent.get(userId) ?? []).filter((time) => now - time < WINDOW_MS);
    if (times.length >= REQUESTS_PER_WINDOW)
      throw new HttpException('조금 뒤에 다시 찾아 주세요.', HttpStatus.TOO_MANY_REQUESTS);
    times.push(now);
    // Forget the user seen longest ago, not everyone, so a crowd cannot reset the window.
    this.recent.delete(userId);
    const oldest = this.recent.keys().next().value;
    if (this.recent.size >= USERS_TRACKED && oldest !== undefined) this.recent.delete(oldest);
    this.recent.set(userId, times);
  }
}
