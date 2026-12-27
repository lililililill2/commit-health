import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ARRIVAL,
  BRIDGE,
  CREEK_HALF,
  FIRE,
  creekAt,
  doorAt,
  edgeAt,
  keepOut,
  layHouses,
  plantTrees,
  routeTo,
  trailTo,
  trunksOf,
} from './village-layout.ts';

const names = ['몽구스', '권채혁', '테스트계정', '망구르딱스', '알맹이', '타쿠야'];
const houses = layHouses(names);
const trunks = trunksOf(plantTrees());
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('gives every neighbour a different house, the same each time', () => {
  assert.deepEqual(layHouses(names), houses);
  assert.equal(layHouses([...names, '한 명 더']).length, 6);
  assert.equal(new Set(houses.map((house) => house.roof)).size, 6);
  assert.equal(new Set(houses.map((house) => house.kind)).size, 6);
});

test('doors and the arrival spot are free to stand on, one door near at a time', () => {
  for (const spot of [ARRIVAL, ...houses.map((house) => house.door)])
    assert.ok(distance(keepOut(spot, houses, trunks), spot) < 0.01);
  houses.forEach((house, i) => assert.equal(doorAt(house.door, houses), i));
  assert.equal(doorAt(ARRIVAL, houses), -1);
});

test('keeps the user out of the creek, fire and houses and inside the clearing', () => {
  assert.ok(distance(keepOut({ x: 0.5, z: 0 }, houses), FIRE) > FIRE.radius);
  for (const x of [-18, -6, 9, 20])
    for (const side of [-0.5, 0.5]) {
      const dry = keepOut({ x, z: creekAt(x) + side }, houses);
      assert.ok(Math.abs(dry.z - creekAt(dry.x)) > CREEK_HALF);
    }
  const onBridge = { x: BRIDGE.x, z: creekAt(BRIDGE.x) };
  assert.deepEqual(keepOut(onBridge, houses), onBridge);
  // A step over the railing leads back onto the bridge instead of along the bank.
  assert.ok(keepOut({ ...onBridge, x: BRIDGE.x + BRIDGE.half }, houses).x < BRIDGE.x + BRIDGE.half);
  for (const house of houses)
    assert.ok(distance(keepOut(house.center, houses), house.center) > 1.8);
  assert.ok(keepOut({ x: 0, z: 90 }, houses).z <= edgeAt(0) + 0.01);
});

test('paths to the doors stay clear of houses and cross the creek on the bridge', () => {
  for (const house of houses)
    for (const point of trailTo(house, houses)) {
      if (Math.abs(point.z - creekAt(point.x)) < CREEK_HALF)
        assert.ok(Math.abs(point.x - BRIDGE.x) < BRIDGE.half);
      for (const other of houses) assert.ok(distance(point, other.center) > 2.4);
    }
});

test('a clicked route reaches every door from anywhere without getting stuck', () => {
  const starts = [
    ARRIVAL,
    { x: 1.5, z: -27 },
    { x: 0, z: 27 },
    ...houses.map((house) => house.door),
  ];
  for (const from of starts)
    for (const house of houses) {
      let at = from;
      const route = routeTo(from, house.door, houses);
      for (let i = 0; i < 3000 && route.length; i++) {
        const dx = route[0].x - at.x;
        const dz = route[0].z - at.z;
        const length = Math.hypot(dx, dz);
        if (length < 0.25) route.shift();
        else
          at = keepOut(
            { x: at.x + (dx / length) * 0.07, z: at.z + (dz / length) * 0.07 },
            houses,
            trunks,
          );
      }
      assert.ok(distance(at, house.door) < 0.4, `${JSON.stringify(from)} → ${house.kind}`);
    }
});
