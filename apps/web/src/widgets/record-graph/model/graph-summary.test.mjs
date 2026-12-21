import assert from 'node:assert/strict';
import test from 'node:test';

import {
  formatMinutes,
  longestStreak,
  peerComparison,
  splitPeriods,
  summarizeGraph,
} from './graph-summary.ts';

const goals = {
  sleepGoalMinutes: 450,
  caffeineLimitMg: 125,
  stretchingPerWeek: 3,
  stepsGoal: 8000,
};

test('compares this month with the same days of last month', () => {
  const periods = splitPeriods({
    today: '2026-12-04',
    from: '2026-11-01',
    days: [
      { date: '2026-11-03', value: 1 },
      { date: '2026-11-20', value: 1 },
      { date: '2026-12-01', value: 1 },
    ],
  });
  assert.deepEqual(
    periods.previous.map((day) => day.date),
    ['2026-11-03'],
  );
  assert.deepEqual(
    periods.current.map((day) => day.date),
    ['2026-12-01'],
  );
  assert.deepEqual(periods.dates, ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']);
});

test('weeks run Monday to Sunday', () => {
  // 2026-12-04 is a Friday: this week starts Nov 30, last week Nov 23.
  const periods = splitPeriods({
    today: '2026-12-04',
    from: '2026-11-01',
    days: [
      { date: '2026-11-22', value: 1 },
      { date: '2026-11-23', value: 1 },
      { date: '2026-11-30', value: 1 },
    ],
  });
  assert.deepEqual(
    periods.lastWeek.map((day) => day.date),
    ['2026-11-23'],
  );
  assert.deepEqual(
    periods.thisWeek.map((day) => day.date),
    ['2026-11-30'],
  );
});

test('formats minutes and finds the longest run of days', () => {
  assert.equal(formatMinutes(432), '7시간 12분');
  assert.equal(formatMinutes(420), '7시간');
  assert.equal(formatMinutes(28), '28분');
  assert.equal(
    longestStreak([
      { date: '2026-12-01', value: 1 },
      { date: '2026-12-02', value: 1 },
      { date: '2026-12-04', value: 1 },
    ]),
    2,
  );
});

test('sleep compares weeks and shows the gap to the goal', () => {
  const summary = summarizeGraph(
    'sleep',
    {
      today: '2026-12-04',
      from: '2026-11-01',
      days: [
        { date: '2026-11-24', value: 400 },
        { date: '2026-12-01', value: 420 },
        { date: '2026-12-02', value: 416 },
      ],
    },
    goals,
  );
  assert.equal(summary.insight.title, '지난주보다 평균 18분 더 잤어요');
  assert.equal(summary.insight.detail, '목표까지 32분 남았어요');
  assert.deepEqual(summary.stats.at(-1), { label: '기록한 날', value: '2일' });
});

test('caffeine counts days over the limit and the change from last month', () => {
  const summary = summarizeGraph(
    'caffeine',
    {
      today: '2026-12-04',
      from: '2026-11-01',
      days: [
        { date: '2026-11-02', value: 200 },
        { date: '2026-12-01', value: 150 },
        { date: '2026-12-02', value: 0 },
      ],
    },
    goals,
  );
  assert.equal(summary.insight.title, '지난달 이맘때보다 카페인을 63% 줄였어요');
  assert.equal(summary.insight.detail, '한도 125mg을 넘긴 날은 1일이에요');
  assert.deepEqual(summary.stats[2], { label: '이번 달 총', value: '150mg' });
});

test('stretching counts what is left for this week', () => {
  const summary = summarizeGraph(
    'stretching',
    {
      today: '2026-12-04',
      from: '2026-11-01',
      days: [{ date: '2026-12-01', value: 1 }],
    },
    goals,
  );
  assert.equal(summary.insight.title, '이번 주 2번만 더 하면 목표 달성이에요');
  assert.equal(summary.insight.detail, '이번 달 1번 했어요');
});

test('peer sleep line follows the age group and feedback points to the recommended range', () => {
  const teen = peerComparison('sleep', 'TEEN', 420);
  assert.deepEqual(teen.line, { value: 375, label: '청소년 평균 6시간 15분' });
  assert.equal(
    teen.feedback,
    '청소년 평균보다 하루 45분 더 자요. 권장 8~10시간까지 1시간 더 필요해요.',
  );

  const adult = peerComparison('sleep', 'ADULT', 450);
  assert.equal(adult.line.value, 408);
  assert.equal(
    adult.feedback,
    '성인 평균보다 하루 42분 더 자요. 권장 7~9시간 안에 들어와 있어요.',
  );
  assert.match(peerComparison('sleep', 'ADULT', 400).feedback, /^성인 평균만큼 자고 있어요/);
});

test('peer caffeine feedback compares the daily average with the age group', () => {
  assert.equal(
    peerComparison('caffeine', 'TEEN', 18).feedback,
    '청소년 평균과 비슷하게 마셔요.',
  );
  assert.equal(
    peerComparison('caffeine', 'TEEN', 60).feedback,
    '청소년 평균보다 하루 44mg 더 마셔요. 오후에는 디카페인으로 바꿔 보는 건 어때요?',
  );
  assert.equal(
    peerComparison('caffeine', 'ADULT', 50).feedback,
    '성인 평균보다 하루 28mg 적게 마셔요.',
  );
});

test('records without a published peer average show no peer line', () => {
  for (const kind of ['steps', 'meal', 'condition', 'stretching', 'meditation'])
    assert.equal(peerComparison(kind, 'TEEN', 10), null);
});
