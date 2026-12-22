import assert from 'node:assert/strict';
import test from 'node:test';

import { askLine, lockedLine } from './retrospective.ts';

const periods = (open) => [
  { period: 'day', open: open.day ?? false, recorded: open.day ? 1 : 0, need: 1 },
  { period: 'week', open: false, recorded: 2, need: 4 },
  { period: 'month', open: false, recorded: 2, need: 15 },
];

test('the first question says when looking back opens', () => {
  assert.match(askLine(undefined), /어느 기간을 돌아볼까요/);
  assert.match(askLine({ firstDay: false, periods: periods({ day: true }) }), /어느 기간/);
  assert.match(askLine({ firstDay: true, periods: periods({}) }), /내일부터/);
  assert.match(askLine({ firstDay: false, periods: periods({}) }), /모자라요/);
});

test('a locked period says how many more days open it', () => {
  assert.equal(
    lockedLine({ period: 'week', open: false, recorded: 2, need: 4 }),
    '회고는 그 기간의 절반 이상 기록해야 열려요. 기록이 너무 적으면 제대로 돌아볼 수 없거든요. 7일 중 4일이 필요한데 지금 2일 모였어요. 2일만 더 모아 봐요!',
  );
  assert.match(lockedLine({ period: 'day', open: false, recorded: 0, need: 1 }), /내일/);
});
