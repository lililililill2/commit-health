import assert from 'node:assert/strict';
import test from 'node:test';

import { isWorn, purchaseState } from './purchase-state.ts';

const bed = { id: 'berry-bed', slot: 'bed', name: '침대', price: 90 };
const pack = {
  id: 'berry-set',
  name: '세트',
  price: 480,
  includes: ['berry-wall', 'berry-rug'],
};

test('waits for the wallet before offering a purchase', () => {
  assert.deepEqual(purchaseState(bed, undefined), { kind: 'loading' });
});

test('tells how many coins are missing', () => {
  assert.deepEqual(purchaseState(bed, { balance: 60, owned: [] }), { kind: 'short', missing: 30 });
  assert.deepEqual(purchaseState(bed, { balance: 90, owned: [] }), { kind: 'ready' });
});

test('an item, or a package whose contents are all owned, cannot be bought again', () => {
  assert.deepEqual(purchaseState(bed, { balance: 999, owned: ['berry-bed'] }), { kind: 'owned' });
  assert.deepEqual(purchaseState(pack, { balance: 999, owned: ['berry-wall'] }), {
    kind: 'ready',
  });
  assert.deepEqual(
    purchaseState(pack, { balance: 0, owned: ['berry-set', 'berry-wall', 'berry-rug'] }),
    { kind: 'owned' },
  );
  // Contents bought one by one: the package would give nothing new.
  assert.deepEqual(purchaseState(pack, { balance: 999, owned: ['berry-wall', 'berry-rug'] }), {
    kind: 'owned',
  });
});

test('a set is worn only while every one of its designs is on the room', () => {
  assert.equal(isWorn(bed, ['berry-bed']), true);
  assert.equal(isWorn(bed, []), false);
  assert.equal(isWorn(bed, undefined), false);
  assert.equal(isWorn(pack, ['berry-wall']), false);
  assert.equal(isWorn(pack, ['berry-rug', 'berry-wall', 'night-sky']), true);
});
