import assert from 'node:assert/strict';
import test from 'node:test';

import { hasSeenRetrospective, koreanToday, markRetrospectiveSeen } from './retrospective.ts';

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
}

test('the bubble comes back on the next Korean day, per user', () => {
  const storage = memoryStorage();
  assert.equal(hasSeenRetrospective(storage, 'user-a', '2026-12-23'), false);
  markRetrospectiveSeen(storage, 'user-a', '2026-12-23');
  assert.equal(hasSeenRetrospective(storage, 'user-a', '2026-12-23'), true);
  assert.equal(hasSeenRetrospective(storage, 'user-a', '2026-12-24'), false);
  assert.equal(hasSeenRetrospective(storage, 'user-b', '2026-12-23'), false);
});

test('the day turns at midnight in Korea, not UTC', () => {
  assert.equal(koreanToday(new Date('2026-12-22T14:59:00Z')), '2026-12-22');
  assert.equal(koreanToday(new Date('2026-12-22T15:00:00Z')), '2026-12-23');
});

test('blocked storage shows the bubble instead of failing', () => {
  const blocked = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.doesNotThrow(() => markRetrospectiveSeen(blocked, 'user-a', '2026-12-23'));
  assert.equal(hasSeenRetrospective(blocked, 'user-a', '2026-12-23'), false);
});
