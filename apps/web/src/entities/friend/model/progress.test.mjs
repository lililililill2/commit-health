import assert from 'node:assert/strict';
import test from 'node:test';

import { goalPercent } from './progress.ts';

test('goalPercent fills the bar toward the daily goal', () => {
  assert.equal(goalPercent(0, 4), 0);
  assert.equal(goalPercent(1, 6), 17);
  assert.equal(goalPercent(3, 4), 75);
  assert.equal(goalPercent(4, 4), 100);
});

test('goalPercent stays full past the goal and safe for bad targets', () => {
  assert.equal(goalPercent(6, 2), 100);
  assert.equal(goalPercent(2, 0), 0);
  assert.equal(goalPercent(-1, 4), 0);
  assert.equal(goalPercent(Number.NaN, 4), 0);
});
