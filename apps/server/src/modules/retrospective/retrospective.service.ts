import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { RECORDED_ACTIVITY_FILTER } from '../../common/activity-kinds.js';
import { generateText, geminiKey } from '../../common/gemini.js';
import { koreanDay } from '../../common/korean-day.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { addDays, mealKcal } from '../records/records-overview.js';
import { RETROSPECTIVE_COINS } from '../shop/shop-catalog.js';
import {
  buildFacts,
  neededDays,
  PERIOD_DAYS,
  PERIODS,
  recordedDay,
  storyOf,
  templateLines,
  type DayRecord,
  type Facts,
  type Period,
} from './retrospective-facts.js';

/** A quiet site-wide cap on AI wording per Korean day; past it the plain lines are shown. */
const SITE_AI_PER_DAY = 500;
/** Enough days for the usual 30 before a day, and a week with the week before it. */
const LOADED_DAYS = 40;
const MAX_LINE = 120;

const dateOf = (day: string) => new Date(`${day}T00:00:00.000Z`);
const dayOf = (date: Date) => date.toISOString().slice(0, 10);
/** Each number with its unit, in order, so "7번" cannot turn into "7일". */
const figures = (text: string) =>
  (
    text
      .replace(/(\d),(\d)/g, '$1$2')
      .match(/\d+(?:\.\d+)?\s*(?:시간|분|시|점|mg|kcal|보|번|일|월|끼|%)?/g) ?? []
  )
    .map((figure) => figure.replace(/\s/g, ''))
    .join(' ');
const TOPICS = [
  /잠(?!깐|시)|잤|수면|주무|(?:^|\s)(?:잔|자고|자며|자서|자는|자면)(?=[\s,]|$)/,
  /컨디션/,
  /카페인/,
  /스트레칭/,
  /명상/,
  /걸음|걸었|걸어|걸으|\d보/,
  /식사|끼니|\d끼|kcal|칼로리/,
];
const topics = (text: string) => TOPICS.map((topic) => topic.test(text)).join();

const SPANS: Record<Period, string> = {
  day: '어제 하루',
  week: '지난 일주일',
};

function prompt(period: Period, story: string[]) {
  return [
    '너는 사용자의 방에 같이 사는 다정한 캐릭터야. 친한 친구에게 말하듯 이야기해.',
    `아래는 ${SPANS[period]}를 돌아보는 이야기의 뼈대 ${story.length}줄이야. 처음부터 끝까지 한 번에 이어지는 이야기로 말해 줘.`,
    '이어지게 말하기:',
    '- 각 대사는 바로 앞 대사를 이어받아. "그래서인지", "그런데", "반대로"처럼 앞뒤 관계에 맞는 말로 자연스럽게 넘어가.',
    '- 같은 말, 같은 문장 끝, 같은 칭찬을 되풀이하지 마. 대사마다 말투와 길이를 조금씩 다르게 해.',
    '- 뼈대를 그대로 읽지 말고 네 말로 풀어서 말해.',
    '지킬 것:',
    `- 뼈대 한 줄이 대사 하나야. 순서를 지키고, 합치거나 나누거나 빼지 말고 정확히 ${story.length}개로 답해.`,
    '- 존댓말 "~요"체로 다정하게. 대사 하나는 한두 문장, 80자 이내.',
    '- 그 줄의 숫자와 단위(번, 일, 점, 시간 등)는 나온 순서대로 한 번씩 모두 써. 다른 숫자는 쓰지 마.',
    '- 그 줄에 없는 기록(잠, 컨디션, 카페인, 스트레칭, 명상, 걸음, 식사)은 그 대사에서 꺼내지 마.',
    '- "신기하게도", "오히려", "그런데 어제는 달랐어요"가 있는 줄은 보통 예상과 반대인 이야기야. 재미있어하며 놀란 듯이 말하고, 그 뜻을 빼지 마.',
    '- 카페인을 언제 마셨는지는 몰라. 시간이나 이르고 늦음을 말하지 마.',
    '- 비교하는 줄은 무엇이 높고 낮은지, 길고 짧은지를 바꾸지 마. 이유는 "~인가 봐요"처럼 짐작으로만 말해.',
    '- 카페인은 커피가 아닐 수도 있으니 꼭 "카페인"이라고 말해.',
    '- 아쉬운 내용은 혼내거나 요구하지 말고 부드럽게 말해. 기록이 없다고 굶었다거나 안 했다고 걱정하지 마.',
    '- 없는 행동이나 기분을 지어내지 마. 이름, 호칭, 이모지, 의학적인 말은 쓰지 마.',
    '- 다른 말 없이 JSON 한 줄로만 답해: {"lines":["대사1","대사2"]}',
    '뼈대:',
    ...story.map((line, index) => `${index + 1}. ${line}`),
  ].join('\n');
}

const FEW = /기록[^.]*(없|적|모자|부족)/;
const UP = /높|올랐|늘었|길었/;
const DOWN = /낮|떨어|줄었|짧|모자/;
/** True when a line that only went one way is told the other way round. */
const flipped = (said: string, fact: string) =>
  (UP.test(fact) && !DOWN.test(fact) && DOWN.test(said)) ||
  (DOWN.test(fact) && !UP.test(fact) && UP.test(said));

/**
 * The AI's wording of the story, or null when the answer is malformed. A line that changes a
 * figure or its unit, drops or adds a kind of record, or turns a comparison around is said as
 * originally written instead.
 */
export function wordStory(text: string, story: string[]): string[] | null {
  const json = /\{[\s\S]*\}/.exec(text)?.[0];
  if (!json) return null;
  let value: unknown;
  try {
    value = (JSON.parse(json) as { lines?: unknown }).lines;
  } catch {
    return null;
  }
  if (!Array.isArray(value) || value.length !== story.length) return null;
  return story.map((fact, index) => {
    const line: unknown = value[index];
    const said = typeof line === 'string' ? line.trim() : '';
    const faithful =
      said.length > 0 &&
      said.length <= MAX_LINE &&
      !said.includes('커피') &&
      figures(said) === figures(fact) &&
      topics(said) === topics(fact) &&
      !flipped(said, fact) &&
      // Being short on records is the reason the look back is short, so it must be said.
      (!FEW.test(fact) || FEW.test(said));
    return faithful ? said : fact;
  });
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
        const story = storyOf(facts);
        const lines = wordStory(
          await generateText(this.config, prompt(period, story), {
            timeoutMs: 20_000,
            temperature: 0.7,
            // A little thinking makes the lines follow on from each other; without it they repeat.
            thinking: 'low',
          }),
          story,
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
          select: { recordDate: true, caffeineMg: true },
        }),
        db.caffeineFreeDay.findMany({ where, select: { recordDate: true } }),
        db.mealRecord.findMany({
          where,
          select: { recordDate: true, kind: true, items: true },
        }),
        db.activitySession.findMany({
          where: {
            ...where,
            status: 'COMPLETED',
            kind: RECORDED_ACTIVITY_FILTER,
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
        meals: 0,
        mealKcal: null,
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
    }
    for (const row of meals) {
      const day = on(row.recordDate);
      if (!day) continue;
      if (row.kind !== 'SNACK' && Array.isArray(row.items) && row.items.length) day.meals += 1;
      const kcal = mealKcal(row.items);
      if (kcal !== null) day.mealKcal = (day.mealKcal ?? 0) + kcal;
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
