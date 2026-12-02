import assert from 'node:assert/strict';
import test from 'node:test';

import { isRoomItemKey, roomCameraDistance, wallOpacity } from './room-config.ts';

test('walls facing the camera fade while the far walls stay', () => {
  const view = { x: Math.SQRT1_2, z: Math.SQRT1_2 };
  assert.equal(wallOpacity({ x: 1, z: 0 }, view), 0);
  assert.equal(wallOpacity({ x: 0, z: 1 }, view), 0);
  assert.equal(wallOpacity({ x: -1, z: 0 }, view), 1);
  assert.equal(wallOpacity({ x: 0, z: -1 }, view), 1);
});

test('narrow screens move the camera back so the room still fits', () => {
  assert.ok(roomCameraDistance(0.5) > roomCameraDistance(1.6));
  assert.equal(roomCameraDistance(1.6), roomCameraDistance(2.4));
});

test('only known room objects are interactive', () => {
  assert.equal(isRoomItemKey('sleep'), true);
  assert.equal(isRoomItemKey('water'), false);
  assert.equal(isRoomItemKey(undefined), false);
});
