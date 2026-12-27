import assert from 'node:assert/strict';
import test from 'node:test';

import { linkFor, visualFor } from './retro-visual.ts';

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
  assert.equal(visualFor('밥은 1,450kcal 정도 먹었네요.', 'sleep'), 'meals');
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
  assert.equal(
    visualFor('스트레칭이나 명상을 한 날엔 컨디션이 더 좋았어요.', 'sleep'),
    'link-activity',
  );
  assert.equal(visualFor('8,000보 이상 걸은 날은 컨디션도 올라갔어요.', 'sleep'), 'link-steps');
});

test('a discovery chart shows the sides the server worked out', () => {
  const chart = {
    days: [],
    goals: { sleepMinutes: 420, caffeineMg: 200, steps: 6000 },
    usual: { sleepMinutes: null, condition: null },
    links: [
      { kind: 'sleep', labels: ['목표만큼 잔 날', '덜 잔 날'], yes: 80, no: 50, unit: 'score' },
    ],
  };
  assert.equal(linkFor('link-sleep', chart)?.yes, 80);
  // No such discovery, or not a discovery at all: the card falls back to the record itself.
  assert.equal(linkFor('link-steps', chart), null);
  assert.equal(linkFor('sleep', chart), null);
  assert.equal(linkFor('link-sleep', { ...chart, links: undefined }), null);
});
