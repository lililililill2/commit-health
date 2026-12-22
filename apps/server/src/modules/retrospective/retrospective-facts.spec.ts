import { describe, expect, it } from '@jest/globals';

import {
  buildFacts,
  formatMinutes,
  isLateCaffeine,
  templateLines,
  type DayRecord,
  type Goals,
} from './retrospective-facts.js';
import { parseLines } from './retrospective.service.js';

const goals: Goals = {
  sleepGoalMinutes: 420,
  caffeineLimitMg: 200,
  stretchingPerWeek: 3,
  meditationPerWeek: 2,
  stepsGoal: 6000,
};

const blank = (date: string): DayRecord => ({
  date,
  sleepMinutes: null,
  condition: null,
  caffeineMg: null,
  lateCaffeine: false,
  meals: 0,
  stretching: 0,
  meditation: 0,
  steps: null,
});
const days = (count: number, start: number, fill: (index: number) => Partial<DayRecord>) =>
  Array.from({ length: count }, (_, index) => ({
    ...blank(`2026-12-${String(start + index).padStart(2, '0')}`),
    ...fill(index),
  }));

describe('retrospective facts', () => {
  it('formats minutes and finds caffeine after 3 pm in Korea', () => {
    expect(formatMinutes(370)).toBe('6시간 10분');
    expect(formatMinutes(420)).toBe('7시간');
    expect(formatMinutes(40)).toBe('40분');
    expect(isLateCaffeine(new Date('2026-12-21T05:59:00Z'))).toBe(false); // 14:59 KST
    expect(isLateCaffeine(new Date('2026-12-21T06:00:00Z'))).toBe(true); // 15:00 KST
  });

  it('says little and suggests a first record when nothing was recorded', () => {
    const facts = buildFacts({
      period: 'day',
      current: days(1, 21, () => ({})),
      previous: [],
      recent: [],
      nextMorningSleep: new Map(),
      goals,
    });
    expect(facts.recordedDays).toBe(0);
    expect(templateLines(facts)).toEqual([
      '어제는 남겨진 기록이 없어서 들려 드릴 이야기가 없어요.',
      '괜찮아요, 오늘부터 하나씩 모아 보면 돼요.',
      '기록이 쌓이면 잘한 점이랑 신기한 발견을 찾아 드릴게요!',
    ]);
  });

  it('praises a day against the goal and the usual, and suggests from the first concern', () => {
    const facts = buildFacts({
      period: 'day',
      current: days(1, 21, () => ({
        sleepMinutes: 450,
        condition: 80,
        caffeineMg: 150,
        lateCaffeine: true,
        meals: 3,
        stretching: 1,
      })),
      previous: [],
      recent: days(30, 1, () => ({ sleepMinutes: 380, condition: 60 })),
      nextMorningSleep: new Map(),
      goals,
    });
    expect(facts.good).toEqual([
      '7시간 30분 잤어요. 목표 7시간을 채웠어요.',
      '잠이 평소보다 1시간 10분 늘었어요.',
      '컨디션이 평소보다 20점 좋았어요.',
      '스트레칭도 했어요.',
    ]);
    expect(facts.watch.map((item) => item.kind)).toEqual(['late-caffeine']);
    expect(facts.suggestion).toBe('오늘은 오후 3시 이후 커피를 참아보는 건 어때요?');
  });

  it('finds links in a week only with enough days on both sides', () => {
    // Four short-sleep days with low condition and late coffee, three long-sleep good days.
    const week = days(7, 15, (index) =>
      index < 4
        ? { sleepMinutes: 330, condition: 50, caffeineMg: 300, lateCaffeine: true, meals: 2 }
        : { sleepMinutes: 450, condition: 80, caffeineMg: 100, meals: 3 },
    );
    const nextMorningSleep = new Map(
      week.map((day, index) => [day.date, index < 4 ? 330 : 450] as const),
    );
    const facts = buildFacts({
      period: 'week',
      current: week,
      previous: days(7, 8, () => ({ sleepMinutes: 400, condition: 60 })),
      recent: [],
      nextMorningSleep,
      goals,
    });
    expect(facts.summary).toBe('지난 일주일 중 7일을 기록했어요.');
    expect(facts.links.map((link) => link.text)).toEqual([
      '목표만큼 잔 날은 덜 잔 날보다 컨디션이 평균 30점 높았어요.',
      '카페인을 늦게 또는 많이 마신 다음 날은 잠이 평균 2시간 짧았어요.',
    ]);
    // The chart draws the same two sides the line talks about.
    expect(facts.links[0]).toMatchObject({ kind: 'sleep', yes: 80, no: 50, unit: 'score' });
    expect(facts.links[1]).toMatchObject({ kind: 'caffeine', yes: 330, no: 450, unit: 'minutes' });
    expect(facts.watch.map((item) => item.kind)).toEqual([
      'sleep-short',
      'late-caffeine',
      'caffeine-over',
    ]);

    const fewDays = buildFacts({
      period: 'week',
      current: days(7, 15, (index) => (index < 2 ? week[index] : {})),
      previous: [],
      recent: [],
      nextMorningSleep,
      goals,
    });
    expect(fewDays.links).toEqual([]);
    expect(fewDays.watch.map((item) => item.text)).toContain('수면 기록이 2일뿐이에요.');
    // Two nights are too few to praise or blame an average.
    expect(fewDays.good.join(' ')).not.toContain('평균');
    expect(fewDays.watch.some((item) => item.text.includes('평균'))).toBe(false);
  });

  it('looks over the last month for links a day or a week cannot show', () => {
    // A month where stretching days and days of 8,000+ steps felt better; goals are never met.
    const month = days(30, 1, (index) =>
      index % 2
        ? { condition: 50, steps: 3000, meals: 2 }
        : { condition: 75, steps: 8000, stretching: 1, meals: 2 },
    );
    const yesterday = month.at(-1)!;
    const facts = buildFacts({
      period: 'day',
      current: [yesterday],
      previous: [],
      recent: month.slice(0, -1),
      nextMorningSleep: new Map(),
      goals: { ...goals, stepsGoal: 20000 },
    });
    expect(facts.links.map((link) => link.text)).toEqual([
      '최근 한 달을 보면 8,000보 이상 걸은 날은 컨디션이 평균 25점 높았어요.',
      '최근 한 달을 보면 스트레칭이나 명상을 한 날은 컨디션이 평균 25점 높았어요.',
    ]);
    expect(facts.links[0].labels).toEqual(['8,000보 이상 걸은 날', '덜 걸은 날']);

    // Yesterday on the better side makes it the user's own story.
    const good = buildFacts({
      period: 'day',
      current: [month[28]],
      previous: [],
      recent: month.slice(0, 28),
      nextMorningSleep: new Map(),
      goals: { ...goals, stepsGoal: 20000 },
    });
    expect(good.links[0].text).toContain('어제도 그런 날이었어요.');
    // Every number in a discovery is one the AI may repeat.
    expect(
      parseLines(
        JSON.stringify({ lines: ['어제를 돌아볼게요.', good.links[0].text, '좋아요!'] }),
        good,
      ),
    ).not.toBeNull();
  });

  it('treats meals without records as not written down, not as skipped', () => {
    const noMeals = buildFacts({
      period: 'day',
      current: days(1, 21, () => ({ sleepMinutes: 450 })),
      previous: [],
      recent: [],
      nextMorningSleep: new Map(),
      goals,
    });
    expect(noMeals.watch).toEqual([
      { kind: 'meals-missing', text: '어제는 식사 기록이 비어 있어요.' },
    ]);
    expect(noMeals.suggestion).toBe('오늘은 먹은 걸 한 끼라도 기록해 볼까요?');

    const someMeals = buildFacts({
      period: 'week',
      current: days(7, 15, (index) => ({ sleepMinutes: 450, meals: index < 2 ? 2 : 0 })),
      previous: [],
      recent: [],
      nextMorningSleep: new Map(),
      goals,
    });
    expect(someMeals.watch.map((item) => item.text)).toEqual(['식사를 기록한 날이 2일이에요.']);
  });

  it('asks for more records when fewer than half the days have any', () => {
    const facts = buildFacts({
      period: 'week',
      current: days(7, 15, (index) => (index < 3 ? { sleepMinutes: 450, meals: 3 } : {})),
      previous: [],
      recent: [],
      nextMorningSleep: new Map(),
      goals,
    });
    // No look back at all: only a friendly ask, saying how many days are needed.
    expect(templateLines(facts)).toEqual(facts.sparse);
    expect(facts.sparse?.[0]).toBe('지난 일주일 동안 3일 기록해 주셨네요. 고마워요!');
    expect(facts.sparse?.join(' ')).toContain('4일 이상 기록이 모이면');

    const enough = buildFacts({
      period: 'week',
      current: days(7, 15, (index) => (index < 4 ? { sleepMinutes: 450, meals: 3 } : {})),
      previous: [],
      recent: [],
      nextMorningSleep: new Map(),
      goals,
    });
    expect(enough.sparse).toBeNull();
  });

  it('adds plain figures for the character to talk about', () => {
    const facts = buildFacts({
      period: 'week',
      current: days(7, 15, (index) => ({
        sleepMinutes: 450,
        meals: 3,
        condition: [60, 70, 90, 65, 70, 60, 75][index],
        caffeineMg: 100,
        steps: 5000,
        stretching: index === 0 ? 1 : 0,
      })),
      previous: [],
      recent: [],
      nextMorningSleep: new Map(),
      goals,
    });
    expect(facts.notes).toEqual([
      '컨디션은 평균 70점이었어요.',
      '컨디션이 가장 좋았던 날은 12월 17일(90점)이에요.',
      '카페인은 기록한 날 평균 100mg 마셨어요.',
      '스트레칭 1번 했어요.',
      '하루 평균 5,000보 걸었어요.',
    ]);
    // Numbers from the notes may be used by the AI.
    expect(
      parseLines(
        JSON.stringify({ lines: ['돌아볼게요.', '17일엔 90점이었어요!', '오늘도 힘내요.'] }),
        facts,
      ),
    ).not.toBeNull();
  });

  it('keeps the plain lines to six with the suggestion last', () => {
    const facts = buildFacts({
      period: 'week',
      current: days(7, 15, () => ({ sleepMinutes: 450, condition: 70, stretching: 1, meals: 3 })),
      previous: days(7, 8, () => ({ sleepMinutes: 400, condition: 60 })),
      recent: [],
      nextMorningSleep: new Map(),
      goals,
    });
    const lines = templateLines(facts);
    expect(lines.length).toBeLessThanOrEqual(6);
    expect(lines[0]).toBe('지난 일주일 중 7일을 기록했어요.');
    expect(lines.at(-1)).toBe('지금처럼만 이어가면 충분해요!');
  });

  it('accepts AI lines only when they are well formed and use known numbers', () => {
    const facts = buildFacts({
      period: 'day',
      current: days(1, 21, () => ({ sleepMinutes: 450, meals: 3 })),
      previous: [],
      recent: [],
      nextMorningSleep: new Map(),
      goals,
    });
    const answer = (lines: unknown) => `답: ${JSON.stringify({ lines })}`;
    expect(
      parseLines(
        answer(['어제를 돌아볼게요.', '7시간 30분이나 잤네요!', '오늘도 화이팅해요.']),
        facts,
      ),
    ).toEqual(['어제를 돌아볼게요.', '7시간 30분이나 잤네요!', '오늘도 화이팅해요.']);
    // 9 hours was never in the facts.
    expect(
      parseLines(answer(['어제를 돌아볼게요.', '9시간 잤어요.', '좋아요.']), facts),
    ).toBeNull();
    expect(parseLines(answer(['하나', '둘']), facts)).toBeNull();
    expect(parseLines('JSON이 아니에요', facts)).toBeNull();
  });
});
