import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import {
  DESIGN_ITEMS,
  ROOM_SLOTS,
  ROOM_THEMES,
  designItem,
  roomDesignOf,
  thumbnailOf,
} from './catalog.ts';

const asset = (path) => new URL(`../../../../public${path}`, import.meta.url);

test('ids are unique and every item has a picture', () => {
  assert.equal(new Set(DESIGN_ITEMS.map((item) => item.id)).size, DESIGN_ITEMS.length);
  for (const item of DESIGN_ITEMS) assert.ok(existsSync(asset(thumbnailOf(item))), item.id);
});

test('a set holds one design per part and costs less than buying them apart', () => {
  for (const theme of ROOM_THEMES) {
    const set = designItem(`${theme.id}-set`);
    const singles = set.includes.map(designItem);
    assert.deepEqual(
      singles.map((item) => item.slot),
      ROOM_SLOTS.map((slot) => slot.id),
    );
    assert.ok(set.price < singles.reduce((sum, item) => sum + item.price, 0));
  }
});

test('every painted part exists in the room model', () => {
  const glb = readFileSync(asset('/models/room/commit-health-room.glb'));
  const { materials } = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  const parts = new Set(materials.map((material) => material.extras?.part).filter(Boolean));
  for (const theme of ROOM_THEMES)
    assert.deepEqual(
      Object.keys(theme.paint).sort(),
      [...parts].filter((part) => part !== 'wall.paper').sort(),
    );
});

test('each item changes only its own part, and a later one wins', () => {
  assert.deepEqual(roomDesignOf([]), { paint: {}, wall: undefined, sky: undefined });
  assert.deepEqual(roomDesignOf(['unknown', 'berry-toString']).paint, {});
  const bed = roomDesignOf(['berry-bed']);
  assert.ok(Object.keys(bed.paint).every((part) => part.startsWith('bed.')));
  const mixed = roomDesignOf(['night-set', 'berry-bed', 'retro-sky']);
  assert.equal(mixed.paint['bed.cover'], bed.paint['bed.cover']);
  assert.equal(mixed.wall.kind, 'stars');
  assert.equal(mixed.sky, '/backgrounds/retro.svg');
});
