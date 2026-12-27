import { describe, expect, it } from '@jest/globals';

import {
  buildFacts,
  formatMinutes,
  templateLines,
  type DayRecord,
  type Goals,
} from './retrospective-facts.js';
import { wordStory } from './retrospective.service.js';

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
  meals: 0,
  mealKcal: null,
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
  it('formats minutes', () => {
    expect(formatMinutes(370)).toBe('6시간 10분');
    expect(formatMinutes(420)).toBe('7시간');
    expect(formatMinutes(40)).toBe('40분');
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
        caffeineMg: 250,
        meals: 3,
        stretching: 1,
      })),
      previous: [],
      recent: days(30, 1, () => ({ sleepMinutes: 380, condition: 60 })),
      nextMorningSleep: new Map(),
      goals,
    });
    expect(facts.good).toEqual(['7시간 30분 잤어요. 목표 7시간을 채웠어요.', '스트레칭도 했어요.']);
    // Both rose, so they are told as one story.
    expect(facts.together).toBe(
      '잠이 평소보다 1시간 10분 늘었는데, 컨디션도 20점 올랐어요. 푹 잔 덕분인가 봐요.',
    );
    expect(facts.watch.map((item) => item.kind)).toEqual(['caffeine-over']);
    expect(facts.suggestion).toBe('오늘은 카페인을 조금만 줄여보는 건 어때요?');
  });

  it('finds links in a week only with enough days on both sides', () => {
    // Four short-sleep days with low condition and late coffee, three long-sleep good days.
    const week = days(7, 15, (index) =>
      index < 4
        ? { sleepMinutes: 330, condition: 50, caffeineMg: 300, meals: 2 }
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
      '카페인을 기준보다 많이 마신 다음 날은 잠이 평균 2시간 짧았어요.',
    ]);
    // The chart draws the same two sides the line talks about.
    expect(facts.links[0]).toMatchObject({ kind: 'sleep', yes: 80, no: 50, unit: 'score' });
    expect(facts.links[1]).toMatchObject({ kind: 'caffeine', yes: 330, no: 450, unit: 'minutes' });
    expect(facts.watch.map((item) => item.kind)).toEqual(['sleep-short', 'caffeine-over']);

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
    // A month where days that met the step goal, with some stretching, felt better.
    const month = days(30, 1, (index) =>
      index % 2
        ? { condition: 50, steps: 3000, meals: 2 }
        : { condition: 75, steps: 8000, stretching: 1, meals: 2 },
    );
    const lookBack = (last: number, stepsGoal: number) =>
      buildFacts({
        period: 'day',
        current: [month[last]],
        previous: [],
        recent: month.slice(0, last),
        nextMorningSleep: new Map(),
        goals: { ...goals, stepsGoal },
      });
    expect(lookBack(29, 6000).links.map((link) => link.text)).toEqual([
      '최근 한 달을 보면 걸음 목표를 채운 날은 컨디션이 평균 25점 높았어요.',
      '그리고 스트레칭이나 명상을 한 날은 컨디션이 평균 25점 높았어요.',
    ]);
    // Yesterday on the better side makes it the user's own story.
    expect(lookBack(28, 6000).links[0].text).toContain('어제도 그런 날이었어요.');
    // A goal met on no day leaves nothing to compare, so nothing is said about steps.
    expect(lookBack(28, 20000).links.map((link) => link.kind)).toEqual(['activity']);
  });

  it('tells records that go against common sense as they are', () => {
    // Heavy caffeine days were followed by longer sleep, and short nights by better days.
    const week = days(7, 15, (index) =>
      index < 4
        ? { sleepMinutes: 330, condition: 85, caffeineMg: 300, meals: 2 }
        : { sleepMinutes: 450, condition: 60, caffeineMg: 100, meals: 2 },
    );
    const facts = buildFacts({
      period: 'week',
      current: week,
      previous: days(7, 8, () => ({ sleepMinutes: 430, condition: 60 })),
      recent: [],
      nextMorningSleep: new Map(week.map((day, index) => [day.date, index < 4 ? 500 : 400])),
      goals,
    });
    expect(facts.links.map((link) => link.text)).toEqual([
      '신기하게도 덜 잔 날은 목표만큼 잔 날보다 컨디션이 평균 25점 높았어요.',
      '신기하게도 카페인을 기준보다 많이 마신 다음 날은 오히려 잠이 평균 1시간 40분 길었어요.',
    ]);
    expect(facts.together).toContain('줄었는데, 컨디션은 오히려');

    // A month where caffeine shortened sleep, except yesterday.
    const month = days(30, 1, (index) => ({ caffeineMg: index % 2 ? 300 : 100, meals: 2 }));
    const next = new Map(month.map((day, index) => [day.date, index % 2 ? 330 : 450]));
    next.set(month[29].date, 480);
    const day = buildFacts({
      period: 'day',
      current: [month[29]],
      previous: [],
      recent: month.slice(0, 29),
      nextMorningSleep: next,
      goals,
    });
    expect(day.links[0].reason).toBe('그런데 어제는 달랐어요.');
    expect(day.watch.map((item) => item.text)).toContain(
      '카페인이 기준 200mg을 넘었는데도, 그날 밤엔 8시간이나 잤어요. 그래도 매일 그렇진 않을 수 있어요.',
    );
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
        // A day without known calories stays out of the average.
        mealKcal: index === 0 ? null : 1500 + index,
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
      '식사는 하루 평균 약 1,504kcal 먹었어요.',
    ]);
  });

  it('says so when there are few records, and tells every kind when there are many', () => {
    const day = (record: Partial<DayRecord>) =>
      templateLines(
        buildFacts({
          period: 'day',
          current: days(1, 21, () => record),
          previous: [],
          recent: [],
          nextMorningSleep: new Map(),
          goals,
        }),
      );
    // Steps come from the phone on their own.
    expect(day({ steps: 3200 })).toEqual([
      '어제는 기록이 많이 없어서, 남겨 주신 것만 돌아볼게요.',
      '3,200보 걸었어요.',
      '오늘 수면, 컨디션 기록도 남겨 주면 다음엔 더 많이 들려 드릴게요!',
    ]);
    expect(day({ sleepMinutes: 300, meals: 2 })).toEqual([
      '어제는 기록이 많이 없어서, 남겨 주신 것만 돌아볼게요.',
      '식사는 2끼 기록했어요.',
      '5시간 잤어요. 목표보다 2시간 모자라요.',
      '오늘 컨디션, 카페인 기록도 남겨 주면 다음엔 더 많이 들려 드릴게요!',
    ]);
    expect(
      day({
        sleepMinutes: 410,
        condition: 80,
        caffeineMg: 150,
        meals: 3,
        mealKcal: 1450,
        stretching: 1,
        steps: 8000,
      }),
    ).toEqual([
      '어제 하루를 돌아볼게요.',
      '6시간 50분 잤어요.',
      '컨디션은 80점이었어요.',
      '스트레칭도 했어요.',
      '8,000보를 걸었어요.',
      '식사는 약 1,450kcal 먹었어요. 카페인은 기준 200mg 안으로 잘 지켰어요.',
      '지금처럼만 이어가면 충분해요!',
    ]);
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

  it('keeps AI wording only for lines that stay true to their fact', () => {
    const story = [
      '지난 일주일 중 7일을 기록했어요.',
      '스트레칭 7번 했어요.',
      '하루 평균 4,469보 걸었어요.',
      '목표만큼 잔 날은 컨디션이 24점 높았어요.',
      '카페인이 기준을 넘었어요.',
    ];
    const answer = (...lines: unknown[]) => `답: ${JSON.stringify({ lines })}`;
    const good = [
      '7일이나 기록했네요!',
      '스트레칭을 7번이나 했네요!',
      '평균 4469보를 걸었네요!',
      '잠을 목표만큼 잔 날엔 컨디션이 24점 높았대요.',
      '카페인이 기준을 살짝 넘었네요.',
    ];
    expect(wordStory(answer(...good), story)).toEqual(good);
    // An added record, "7번" told as "7일", a new number, a turned comparison and a guess that
    // caffeine means coffee all go back to the fact.
    expect(
      wordStory(
        answer(
          '7일을 돌아봐요. 잠도 푹 잤네요!',
          '스트레칭을 7일 모두 했네요!',
          '9000보를 걸었네요!',
          '잠을 목표만큼 잔 날엔 컨디션이 24점 낮았대요.',
          '카페인이 기준을 넘었네요, 커피였나요?',
        ),
        story,
      ),
    ).toEqual(story);
    // Calories keep their number and unit too.
    const ate = ['식사는 약 1,450kcal 먹었어요.'];
    expect(wordStory(answer('밥은 1450kcal 정도 드셨네요!'), ate)).toEqual([
      '밥은 1450kcal 정도 드셨네요!',
    ]);
    expect(wordStory(answer('식사는 1450끼 드셨네요!'), ate)).toEqual(ate);
    // A merged or missing line would shift the rest, so the whole answer is refused.
    expect(wordStory(answer('하나', '둘'), story)).toBeNull();
    expect(wordStory('JSON이 아니에요', story)).toBeNull();
    // Few records must be said, not smoothed over.
    const few = ['어제는 기록이 많이 없어서, 남겨 주신 것만 돌아볼게요.'];
    expect(wordStory(answer('어제 하루를 같이 돌아봐요!'), few)).toEqual(few);
  });
});
