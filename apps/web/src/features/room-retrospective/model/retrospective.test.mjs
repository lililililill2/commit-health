import assert from 'node:assert/strict';
import test from 'node:test';

import { askLine } from './retrospective.ts';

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
