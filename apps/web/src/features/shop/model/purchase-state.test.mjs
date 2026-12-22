import assert from 'node:assert/strict';
import test from 'node:test';

import { purchaseState } from './purchase-state.ts';

const pin = { id: 'star-pin', tab: 'cosmetic', name: '별 머리핀', price: 90 };
const pack = {
  id: 'all-nighter',
  tab: 'package',
  name: '밤샘',
  price: 480,
  includes: ['round-glasses', 'desk-lamp'],
};

test('waits for the wallet before offering a purchase', () => {
  assert.deepEqual(purchaseState(pin, undefined), { kind: 'loading' });
});

test('tells how many coins are missing', () => {
  assert.deepEqual(purchaseState(pin, { balance: 60, owned: [] }), { kind: 'short', missing: 30 });
  assert.deepEqual(purchaseState(pin, { balance: 90, owned: [] }), { kind: 'ready' });
});

test('an item, or a package whose contents are all owned, cannot be bought again', () => {
  assert.deepEqual(purchaseState(pin, { balance: 999, owned: ['star-pin'] }), { kind: 'owned' });
  assert.deepEqual(purchaseState(pack, { balance: 999, owned: ['round-glasses'] }), {
    kind: 'ready',
  });
  assert.deepEqual(
    purchaseState(pack, { balance: 0, owned: ['all-nighter', 'round-glasses', 'desk-lamp'] }),
    { kind: 'owned' },
  );
  // Contents bought one by one: the package would give nothing new.
  assert.deepEqual(purchaseState(pack, { balance: 999, owned: ['round-glasses', 'desk-lamp'] }), {
    kind: 'owned',
  });
});
