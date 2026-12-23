import assert from 'node:assert/strict';
import test from 'node:test';

import { coinReasons } from './coin-reasons.ts';

const wallet = ({
  earned = 100,
  records = 1,
  bonus = false,
  steps = 0,
  stepCoins = 0,
  retrospective = false,
} = {}) => ({
  balance: earned,
  earned,
  spent: 0,
  today: { records, target: 2, coins: 0, bonus, steps, stepCoins, retrospective },
  rule: { perRecord: 10, goalBonus: 10, steps: [], gift: 10, retrospective: 10 },
  owned: [],
});

test('a record that meets the goal shows both the record and the bonus', () => {
  assert.deepEqual(coinReasons(wallet(), wallet({ earned: 120, records: 2, bonus: true })), [
    { label: '기록', coins: 10 },
    { label: '목표 달성', coins: 10 },
  ]);
});

test('step tiers and opened gifts are told apart', () => {
  assert.deepEqual(coinReasons(wallet(), wallet({ earned: 110, steps: 6_200, stepCoins: 10 })), [
    { label: '걸음 6,200보', coins: 10 },
  ]);
  assert.deepEqual(coinReasons(wallet(), wallet({ earned: 110 })), [
    { label: '친구 선물', coins: 10 },
  ]);
});

test('coins for hearing the look back are not mistaken for a gift', () => {
  assert.deepEqual(coinReasons(wallet(), wallet({ earned: 110, retrospective: true })), [
    { label: '회고 듣기', coins: 10 },
  ]);
});

test('nothing is shown when no coins were earned', () => {
  assert.deepEqual(coinReasons(wallet(), wallet()), []);
  assert.deepEqual(coinReasons(wallet({ earned: 120 }), wallet({ earned: 110, records: 0 })), []);
});
