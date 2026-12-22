import assert from 'node:assert/strict';
import test from 'node:test';

import { compareDays, linkSides, visualFor } from './retro-visual.ts';

test('each line gets the chart of the topic it names first', () => {
  assert.equal(visualFor('평균 12시간 12분 자며 목표 12시간을 채웠어요.', 'summary'), 'sleep');
  assert.equal(visualFor('잠이 늘어난 덕분인지 컨디션이 83점이나 되었네요.', 'summary'), 'sleep');
  assert.equal(
    visualFor('컨디션이 좋았는데 스트레칭도 하고 4,289보를 걸었어요.', 'sleep'),
    'condition',
  );
  assert.equal(visualFor('카페인을 195mg 마셔 기준을 넘었어요.', 'sleep'), 'caffeine');
  assert.equal(visualFor('하루 평균 4,469보를 걸었어요.', 'sleep'), 'steps');
  assert.equal(visualFor('스트레칭 7번, 명상 3번 했어요.', 'sleep'), 'activity');
  assert.equal(visualFor('지난 일주일 중 7일을 기록했어요.', 'sleep'), 'summary');
  // Nothing to show: keep the chart that was up.
  assert.equal(visualFor('정말 대단해요!', 'steps'), 'steps');
});

test('a discovery line shows the comparison it talks about', () => {
  assert.equal(visualFor('목표만큼 잔 날은 컨디션이 평균 24점 높았어요.', 'sleep'), 'link-sleep');
  assert.equal(
    visualFor('커피를 늦게 마신 다음 날은 잠이 2시간 짧았대요.', 'sleep'),
    'link-caffeine',
  );
  assert.equal(visualFor('걸음 목표를 채운 날은 컨디션이 13점 높았대요.', 'sleep'), 'link-steps');
});

const day = (fields) => ({
  date: '2026-12-16',
  sleepMinutes: null,
  condition: null,
  caffeineMg: null,
  lateCaffeine: false,
  meals: 0,
  stretching: 0,
  meditation: 0,
  steps: null,
  nextSleepMinutes: null,
  ...fields,
});

test('discovery sides average only days that have both values', () => {
  const days = [
    day({ sleepMinutes: 480, condition: 80 }),
    day({ sleepMinutes: 500, condition: 70 }),
    day({ sleepMinutes: 360, condition: 50 }),
    day({ sleepMinutes: 360 }),
  ];
  assert.deepEqual(
    compareDays(
      days,
      (d) => d.sleepMinutes >= 420,
      (d) => d.condition,
    ),
    { yes: 75, no: 50 },
  );
  const chart = { days, goals: { sleepMinutes: 420, caffeineMg: 100, steps: 2000 }, usual: {} };
  assert.deepEqual(linkSides('link-steps', chart)?.yes, null);
  assert.equal(linkSides('sleep', chart), null);
});
