import assert from 'node:assert/strict';
import test from 'node:test';

import { conditionChange, conditionLabel } from './condition-label.ts';

test('conditionLabel picks the band at each boundary', () => {
  assert.equal(conditionLabel(0), '많이 힘들어요');
  assert.equal(conditionLabel(19), '많이 힘들어요');
  assert.equal(conditionLabel(20), '조금 지쳤어요');
  assert.equal(conditionLabel(59), '보통이에요');
  assert.equal(conditionLabel(60), '좋아요');
  assert.equal(conditionLabel(100), '아주 좋아요');
});

test('conditionChange compares with yesterday only when it was recorded', () => {
  assert.equal(conditionChange(70, null), null);
  assert.equal(conditionChange(70, 70), '어제와 같아요');
  assert.equal(conditionChange(75, 70), '어제보다 5점 올랐어요');
  assert.equal(conditionChange(60, 72), '어제보다 12점 내려갔어요');
});
