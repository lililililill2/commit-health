import assert from 'node:assert/strict';
import test from 'node:test';

import {
  MAX_PICK_QUANTITY,
  remainingPicks,
  setPickQuantity,
  togglePick,
} from './caffeine-picks.ts';

test('adds new drinks below the others and takes a chosen drink out on a second click', () => {
  let picks = togglePick([], 'latte', false);
  picks = togglePick(picks, 'hot6', false);
  picks = setPickQuantity(picks, 'latte', 3);
  assert.deepEqual(picks, [
    { id: 'latte', quantity: 3 },
    { id: 'hot6', quantity: 1 },
  ]);
  assert.deepEqual(togglePick(picks, 'latte', false), [{ id: 'hot6', quantity: 1 }]);
});

test('editing a record keeps a single drink', () => {
  const picks = togglePick([], 'latte', true);
  assert.deepEqual(togglePick(picks, 'hot6', true), [{ id: 'hot6', quantity: 1 }]);
  assert.deepEqual(togglePick(picks, 'latte', true), []);
});

test('keeps quantities between 1 and the maximum', () => {
  const picks = [{ id: 'latte', quantity: 2 }];
  assert.equal(setPickQuantity(picks, 'latte', 0)[0].quantity, 1);
  assert.equal(setPickQuantity(picks, 'latte', 99)[0].quantity, MAX_PICK_QUANTITY);
});

test('leaves only the unsaved drinks after a partly failed save', () => {
  const picks = [
    { id: 'latte', quantity: 2 },
    { id: 'hot6', quantity: 3 },
    { id: 'monster', quantity: 1 },
  ];
  assert.deepEqual(remainingPicks(picks, [2, 1]), [
    { id: 'hot6', quantity: 2 },
    { id: 'monster', quantity: 1 },
  ]);
  assert.deepEqual(remainingPicks(picks, [2, 3, 1]), []);
});
