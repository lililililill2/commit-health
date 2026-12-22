import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { generateText, geminiKey } from '../../common/gemini.js';
import { koreanDay } from '../../common/korean-day.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { addDays } from '../records/records-overview.js';
import { RETROSPECTIVE_COINS } from '../shop/shop-catalog.js';
import {
  buildFacts,
  isLateCaffeine,
  neededDays,
  PERIOD_DAYS,
  PERIODS,
  recordedDay,
  templateLines,
  type DayRecord,
  type Facts,
  type Period,
} from './retrospective-facts.js';

/** A quiet site-wide cap on AI wording per Korean day; past it the plain lines are shown. */
const SITE_AI_PER_DAY = 500;
/** Enough days for the usual 30 before a day, and a week with the week before it. */
const LOADED_DAYS = 40;
const MAX_LINE = 90;

const dateOf = (day: string) => new Date(`${day}T00:00:00.000Z`);
const dayOf = (date: Date) => date.toISOString().slice(0, 10);
const numbers = (text: string) => text.replace(/(\d),(\d)/g, '$1$2').match(/\d+/g) ?? [];

const SPANS: Record<Period, string> = {
  day: '어제 하루',
  week: '지난 일주일',
};

function prompt(facts: Facts) {
  const list = (items: string[]) => (items.length ? items.join(' / ') : '없음');
  return [
    '너는 사용자의 방에 같이 사는 다정한 캐릭터야.',
    `아래 사실만 가지고 ${SPANS[facts.period]} 회고를 6~9개의 대사로 이야기해 줘.`,
    '규칙:',
    '- 존댓말 "~요"체로, 친한 친구처럼 다정하고 말랑말랑하게. 대사 하나는 한두 문장, 60자 이내.',
    '- 혼내거나 몰아붙이는 말투는 절대 쓰지 마. "~해 주세요", "너무 적어요" 같은 요구나 지적 대신 "~해 볼까요?"처럼 가볍게 제안해.',
    `- 첫 대사는 ${SPANS[facts.period]}를 같이 돌아보자는 말로 시작해.`,
    '- 사실에 있는 숫자만 그대로 쓰고, 새 숫자나 새 사실을 만들지 마.',
    '- 사실에 없는 행동이나 기분(열심히 보냈다, 맛있게 먹었다 등)을 지어내지 마. 응원과 공감은 해도 돼.',
    '- 기록을 하나씩 따로 읽어 주지 마. 잠과 컨디션, 카페인과 잠처럼 서로 이어서 "~해서 ~했나 봐요" 하고 흐름으로 이야기해.',
    '- 잘한 점은 숫자를 들어 구체적으로 칭찬하고, 왜 좋은지 한마디 덧붙여.',
    '- "참고"는 이야기를 잇는 데 필요한 것만 골라 써.',
    '- 아쉬운 점은 한 줄로만, 탓하지 말고 "다음엔 이렇게 해 보면 좋겠어요"처럼 부드럽게.',
    '- "발견"은 가장 재미있는 이야기야. 하나도 빼지 말고 하나당 한 대사로, "잠을 충분히 잔 날은 컨디션도 좋았어요. 잠이 힘이 되나 봐요"처럼 이유를 짐작하듯 신기하게 이어 줘. 숫자는 확실하게 말하고, 이유만 "~인가 봐요"로 짐작해.',
    '- 발견에 나오지 않은 연결은 지어내지 마.',
    '- 마지막 대사는 "다음에 해볼 것"을 작고 구체적인 행동으로 권해.',
    '- 사용자 이름이나 호칭은 부르지 마.',
    '- 기록이 없거나 적은 것은 기록을 안 했다는 뜻이야. 굶었다거나 안 했다고 걱정하지 마.',
    '- 병명, 진단, 약, 치료 같은 의학적인 말과 이모지는 쓰지 마.',
    '- 다른 말 없이 JSON 한 줄로만 답해: {"lines":["대사1","대사2"]}',
    '사실:',
    `- 요약: ${facts.summary}`,
    `- 잘한 점: ${list(facts.good)}`,
    `- 참고: ${list(facts.notes)}`,
    `- 아쉬운 점: ${list(facts.watch.map((item) => item.text))}`,
    `- 발견: ${list(facts.links.map((link) => link.text))}`,
    `- 다음에 해볼 것: ${facts.suggestion}`,
  ].join('\n');
}

/**
 * Reads the AI's lines, or null if they are malformed or use a number the facts do not have, so
 * a made-up figure never reaches the user.
 */
export function parseLines(text: string, facts: Facts): string[] | null {
  const json = /\{[\s\S]*\}/.exec(text)?.[0];
  if (!json) return null;
  let value: unknown;
  try {
    value = (JSON.parse(json) as { lines?: unknown }).lines;
  } catch {
    return null;
  }
  if (!Array.isArray(value) || value.length < 3 || value.length > 10) return null;
  const lines = value.map((line) => (typeof line === 'string' ? line.trim() : ''));
  if (lines.some((line) => !line || line.length > MAX_LINE)) return null;
  const known = new Set(
    numbers(
      [
        facts.summary,
        ...facts.good,
        ...facts.notes,
        ...facts.watch.map((item) => item.text),
        ...facts.links.map((link) => link.text),
        facts.suggestion,
      ].join(' '),
    ),
  );
  if (lines.some((line) => numbers(line).some((number) => !known.has(number)))) return null;
  return lines;
}

const validLines = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every((line) => typeof line === 'string');

type Loaded = {
  days: Map<string, DayRecord>;
  range: (end: string, length: number) => DayRecord[];
};
type Goals = Parameters<typeof buildFacts>[0]['goals'];

function factsOf(period: Period, { days, range }: Loaded, to: string, goals: Goals) {
  const length = PERIOD_DAYS[period];
  const nextMorningSleep = new Map<string, number>();
  for (const day of days.values()) {
    const sleep = days.get(addDays(day.date, 1))?.sleepMinutes;
    if (sleep != null) nextMorningSleep.set(day.date, sleep);
  }
  return buildFacts({
    period,
    current: range(to, length),
    previous: range(addDays(to, -length), length),
    recent: range(addDays(to, -1), 30),
    nextMorningSleep,
    goals,
  });
}

const average = (values: (number | null)[]) => {
  const known = values.filter((value): value is number => value !== null);
  return known.length
    ? Math.round(known.reduce((sum, value) => sum + value, 0) / known.length)
    : null;
};

/**
 * The period's days for the room's charts: each day's records plus the sleep the next morning
 * (for caffeine), the goals, and the usual values the facts compare against.
 */
function chartOf(
  period: Period,
  { days, range }: Loaded,
  to: string,
  goals: Goals,
  links: Facts['links'],
) {
  const length = PERIOD_DAYS[period];
  const base = period === 'day' ? range(addDays(to, -1), 30) : range(addDays(to, -length), length);
  return {
    days: range(to, length).map((day) => ({
      ...day,
      nextSleepMinutes: days.get(addDays(day.date, 1))?.sleepMinutes ?? null,
    })),
    goals: {
      sleepMinutes: goals.sleepGoalMinutes,
      caffeineMg: goals.caffeineLimitMg,
      steps: goals.stepsGoal,
    },
    usual: {
      sleepMinutes: average(base.map((day) => day.sleepMinutes)),
      condition: average(base.map((day) => day.condition)),
    },
    // The two sides of each discovery, worked out with the facts so the chart matches the line.
    links: links.map(({ kind, labels, yes, no, unit }) => ({ kind, labels, yes, no, unit })),
  };
}

@Injectable()
export class RetrospectiveService {
  private readonly logger = new Logger(RetrospectiveService.name);
  private daily = { day: '', count: 0 };

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /** The character's lines looking back over the period that ended yesterday. */
  async get(userId: string, period: Period, now = new Date()) {
    const today = koreanDay(now).recordDate;
    const to = addDays(today, -1);
    const from = addDays(to, -(PERIOD_DAYS[period] - 1));
    const db = this.prisma.client;
    const profile = await db.userProfile.findUnique({
      where: { userId },
      select: {
        sleepGoalMinutes: true,
        caffeineLimitMg: true,
        stretchingPerWeek: true,
        meditationPerWeek: true,
        stepsGoal: true,
      },
    });
    if (!profile) throw new ForbiddenException('프로필을 먼저 만들어 주세요.');
    const [saved, loaded] = await Promise.all([
      db.retrospective.findUnique({
        where: { userId_period_endDate: { userId, period, endDate: dateOf(to) } },
        select: { lines: true },
      }),
      this.days(userId, to, today),
    ]);
    // The period's own numbers, so the room can draw a small chart beside each line.
    const facts = factsOf(period, loaded, to, profile);
    const chart = chartOf(period, loaded, to, profile, facts.links);
    // Only full look backs are kept, so a saved one is always complete.
    if (saved && validLines(saved.lines))
      return { period, from, to, lines: saved.lines, complete: true, chart };

    // Nothing or too little to look back on: a friendly ask to keep recording, no AI needed.
    if (!facts.sparse && geminiKey(this.config) && this.allowAi(today)) {
      try {
        const lines = parseLines(
          await generateText(this.config, prompt(facts), {
            timeoutMs: 15_000,
            temperature: 0.7,
            // Only rewording facts already worked out: about a sixth of the cost of "low".
            thinking: 'minimal',
          }),
          facts,
        );
        if (lines) {
          await db.retrospective.createMany({
            data: [{ userId, period, endDate: dateOf(to), lines }],
            skipDuplicates: true,
          });
          return { period, from, to, lines, complete: true, chart };
        }
        this.logger.warn('Retrospective AI answer rejected; using plain lines');
      } catch {
        this.logger.warn('Retrospective AI unavailable; using plain lines');
      }
    }
    // Not complete when there was too little to look back on: only an ask to record more.
    return { period, from, to, lines: templateLines(facts), complete: !facts.sparse, chart };
  }

  /**
   * Coins for hearing a look back to the end, once per Korean day. A short "record a bit more"
   * answer earns nothing, so the coins still come from keeping records.
   */
  async reward(userId: string, period: Period, now = new Date()) {
    const { complete } = await this.get(userId, period, now);
    if (!complete) return { rewarded: false, coins: 0 };
    const { count } = await this.prisma.client.retrospectiveReward.createMany({
      data: [
        {
          userId,
          recordDate: dateOf(koreanDay(now).recordDate),
          coins: RETROSPECTIVE_COINS,
        },
      ],
      skipDuplicates: true,
    });
    return { rewarded: count === 1, coins: count === 1 ? RETROSPECTIVE_COINS : 0 };
  }

  private allowAi(today: string) {
    if (this.daily.day !== today) this.daily = { day: today, count: 0 };
    if (this.daily.count >= SITE_AI_PER_DAY) return false;
    this.daily.count += 1;
    return true;
  }

  /**
   * Which periods can be looked back on yet, and how many days with records each has, so the
   * room can show locked periods and what opens them. No AI, so it is cheap to ask.
   */
  async status(userId: string, now = new Date()) {
    const today = koreanDay(now).recordDate;
    const to = addDays(today, -1);
    const [user, { range }] = await Promise.all([
      this.prisma.client.user.findUnique({ where: { id: userId }, select: { createdAt: true } }),
      this.days(userId, to, today),
    ]);
    return {
      // Joined today: nothing to look back on yet, and the character says when it will be.
      firstDay: Boolean(user && koreanDay(user.createdAt).recordDate === today),
      periods: PERIODS.map((period) => {
        const recorded = range(to, PERIOD_DAYS[period]).filter(recordedDay).length;
        const need = neededDays(period);
        return { period, open: recorded >= need, recorded, need };
      }),
    };
  }

  /** The user's records by Korean day over the loaded span, ending today. */
  private async days(userId: string, to: string, today: string) {
    const start = addDays(to, -(LOADED_DAYS - 1));
    // Through today, for the sleep that followed yesterday's caffeine.
    const where = { userId, recordDate: { gte: dateOf(start), lte: dateOf(today) } };
    const db = this.prisma.client;
    const [sleeps, conditions, caffeine, caffeineFree, meals, sessions, metrics] =
      await Promise.all([
        db.sleepRecord.findMany({ where, select: { recordDate: true, durationMinutes: true } }),
        db.conditionRecord.findMany({ where, select: { recordDate: true, score: true } }),
        db.caffeineRecord.findMany({
          where,
          select: { recordDate: true, caffeineMg: true, consumedAt: true },
        }),
        db.caffeineFreeDay.findMany({ where, select: { recordDate: true } }),
        db.mealRecord.findMany({
          where: { ...where, kind: { not: 'SNACK' } },
          select: { recordDate: true, items: true },
        }),
        db.activitySession.findMany({
          where: {
            ...where,
            status: 'COMPLETED',
            kind: { in: ['MEDITATION', 'SHOULDER_CROSS_BODY'] },
          },
          select: { recordDate: true, kind: true },
        }),
        db.dailyAppMetric.findMany({ where, select: { recordDate: true, steps: true } }),
      ]);

    const days = new Map<string, DayRecord>();
    for (let day = start; day <= today; day = addDays(day, 1))
      days.set(day, {
        date: day,
        sleepMinutes: null,
        condition: null,
        caffeineMg: null,
        lateCaffeine: false,
        meals: 0,
        stretching: 0,
        meditation: 0,
        steps: null,
      });
    const on = (date: Date) => days.get(dayOf(date));
    for (const row of sleeps) {
      const day = on(row.recordDate);
      if (day) day.sleepMinutes = row.durationMinutes;
    }
    for (const row of conditions) {
      const day = on(row.recordDate);
      if (day) day.condition = row.score;
    }
    for (const row of caffeineFree) {
      const day = on(row.recordDate);
      if (day && day.caffeineMg === null) day.caffeineMg = 0;
    }
    for (const row of caffeine) {
      const day = on(row.recordDate);
      if (!day) continue;
      day.caffeineMg = (day.caffeineMg ?? 0) + row.caffeineMg.toNumber();
      if (isLateCaffeine(row.consumedAt)) day.lateCaffeine = true;
    }
    for (const row of meals) {
      const day = on(row.recordDate);
      if (day && Array.isArray(row.items) && row.items.length) day.meals += 1;
    }
    for (const row of sessions) {
      const day = on(row.recordDate);
      if (!day) continue;
      if (row.kind === 'MEDITATION') day.meditation += 1;
      else day.stretching += 1;
    }
    for (const row of metrics) {
      const day = on(row.recordDate);
      if (day) day.steps = row.steps;
    }

    const range = (end: string, length: number) =>
      Array.from({ length }, (_, index) => days.get(addDays(end, index - length + 1))!);
    return { days, range };
  }
}
