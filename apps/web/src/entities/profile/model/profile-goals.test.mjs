import assert from 'node:assert/strict';
import test from 'node:test';

import { daysTogether, stepGoal } from './profile-goals.ts';

test('goal steppers move by their step and stop at the limits', () => {
  assert.equal(stepGoal('sleepGoalMinutes', 450, 1), 480);
  assert.equal(stepGoal('sleepGoalMinutes', 720, 1), 720);
  assert.equal(stepGoal('sleepGoalMinutes', 240, -1), 240);
  assert.equal(stepGoal('caffeineLimitMg', 0, -1), 0);
  assert.equal(stepGoal('stretchingPerWeek', 7, 1), 7);
  assert.equal(stepGoal('stepsGoal', 8000, -1), 7500);
});

test('days together count the joining Korean day as day 1', () => {
  // Joined at 23:30 KST on Dec 1.
  const joined = '2026-12-01T14:30:00.000Z';
  assert.equal(daysTogether(joined, new Date('2026-12-01T14:50:00.000Z')), 1);
  // 00:10 KST on Dec 2 is already the second day.
  assert.equal(daysTogether(joined, new Date('2026-12-01T15:10:00.000Z')), 2);
  assert.equal(daysTogether(joined, new Date('2027-01-15T03:00:00.000Z')), 46);
});
