import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import {
  DESIGN_ITEMS,
  ROOM_SLOTS,
  changeDesigns,
  designItem,
  designModel,
  roomDesignOf,
  thumbnailOf,
} from './catalog.ts';
import {
  CHARACTER_ITEMS,
  SHOP_CATALOG,
} from '../../../../../server/src/modules/shop/shop-catalog.ts';

const asset = (path) => new URL(`../../../../public${path}`, import.meta.url);
const singles = DESIGN_ITEMS.filter((item) => item.slot);
const sets = DESIGN_ITEMS.filter((item) => item.includes);

test('every item has a picture and every design its 3D model', () => {
  assert.equal(new Set(DESIGN_ITEMS.map((item) => item.id)).size, DESIGN_ITEMS.length);
  for (const item of DESIGN_ITEMS) assert.ok(existsSync(asset(thumbnailOf(item))), item.id);
  // Pets are built in code.
  for (const item of singles.filter(({ slot }) => slot !== 'pet'))
    assert.ok(existsSync(asset(designModel(item.id))), item.id);
});

test('the server sells the same items for the same prices', () => {
  const web = DESIGN_ITEMS.map(({ id, slot, price, includes }) => [id, { price, slot, includes }]);
  const plain = (value) => JSON.parse(JSON.stringify(value));
  // Character props are compared with the profile's own list.
  assert.deepEqual(plain({ ...Object.fromEntries(web), ...CHARACTER_ITEMS }), plain(SHOP_CATALOG));
});

test('a set holds at most one design per part and costs less than buying them apart', () => {
  for (const set of sets) {
    const contents = set.includes.map((id) => designItem(id));
    const slots = contents.map((item) => item.slot);
    assert.equal(new Set(slots).size, slots.length, set.id);
    assert.ok(set.price < contents.reduce((sum, item) => sum + item.price, 0), set.id);
  }
});

test('the room model marks the parts that designs replace', () => {
  const glb = readFileSync(asset('/models/room/commit-health-room.glb'));
  const { nodes } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  const marked = new Set(nodes.map((node) => node.extras?.slot).filter(Boolean));
  // The outside, the living corner and pets are empty until a design fills them; walls are covered.
  const added = ['world', 'wall', 'living', 'pet'];
  assert.deepEqual(
    [...marked].sort(),
    ROOM_SLOTS.map((slot) => slot.id)
      .filter((slot) => !added.includes(slot))
      .sort(),
  );
});

test('each item changes only its own part, and a later one wins', () => {
  assert.deepEqual(roomDesignOf([]), {});
  assert.deepEqual(roomDesignOf(['unknown', 'toString']), {});
  assert.deepEqual(roomDesignOf(['bed-tent']), { bed: 'bed-tent' });
  const mixed = roomDesignOf(['pumpkin-set', 'bed-tent', 'world-space']);
  assert.equal(mixed.bed, 'bed-tent');
  assert.equal(mixed.world, 'world-space');
  assert.equal(mixed.wall, 'wall-crypt');
});

test('putting an item on replaces its part, and taking a set off keeps the other designs', () => {
  assert.deepEqual(changeDesigns(['bed-boat', 'world-city'], 'bed-tent', true).sort(), [
    'bed-tent',
    'world-city',
  ]);
  const worn = changeDesigns(['bed-boat'], 'pumpkin-set', true);
  assert.deepEqual(worn.sort(), [...designItem('pumpkin-set').includes].sort());
  assert.deepEqual(changeDesigns([...worn, 'other'], 'pumpkin-set', false), ['other']);
});
