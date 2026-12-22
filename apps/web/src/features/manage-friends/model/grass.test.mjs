import assert from 'node:assert/strict';
import test from 'node:test';

import { grassLevel } from './grass.ts';

test('grassLevel shades by records that day, up to all six', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(grassLevel), [0, 1, 2, 2, 3, 3, 4]);
});

test('grassLevel treats bad counts as empty and caps above six', () => {
  assert.equal(grassLevel(-1), 0);
  assert.equal(grassLevel(Number.NaN), 0);
  assert.equal(grassLevel(9), 4);
});
