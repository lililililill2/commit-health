import assert from 'node:assert/strict';
import test from 'node:test';

import { blockArea, canWalkStraight, createFloorGrid, isFree, planWalk } from './floor-grid.ts';
import { PERSONAL_SPACE, createFollower } from './pet-follow.ts';

const TEMPER = { speed: 3.3, reaction: 0.3, gap: 1.3 };
const VIEW = Math.PI / 4;
const FRAME = 1 / 60;
const between = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** A 10 x 10 room with a table in the middle. */
function room() {
  const grid = createFloorGrid({ minX: -5, minZ: -5, maxX: 5, maxZ: 5 }, 0.2);
  blockArea(grid, { minX: -1, minZ: -1, maxX: 1, maxZ: 1 }, 0.35);
  return {
    grid,
    isFree: (point) => isFree(grid, point),
    isStraight: (from, to) => canWalkStraight(grid, from, to),
    plan: (from, to) => planWalk(grid, from, to),
  };
}

/** Walks the owner through the points like the room does, checking the pet every frame. */
function play(floor, owner, pet, points, seconds, check = () => undefined) {
  const route = [...points];
  let before = { ...pet.state };
  for (let t = 0; t < seconds; t += FRAME) {
    let move = 2.4 * FRAME;
    while (route.length && move > 0) {
      const left = between(owner, route[0]);
      owner.heading = Math.atan2(route[0].x - owner.x, route[0].z - owner.z);
      const step = Math.min(left, move);
      owner.x += Math.sin(owner.heading) * step;
      owner.z += Math.cos(owner.heading) * step;
      move -= step;
      if (left <= step + 1e-9) route.shift();
    }
    pet.update(FRAME, owner, VIEW, floor);
    check(before, pet.state, t);
    before = { ...pet.state };
  }
}

function start(random = () => 0.5) {
  const floor = room();
  const owner = { x: -3, z: 3, heading: 0 };
  const pet = createFollower(TEMPER, random);
  pet.appear(owner, VIEW, floor);
  return { floor, owner, pet };
}

test('follows around furniture without cutting through it, jumping or bumping into the owner', () => {
  const { floor, owner, pet } = start();
  const goal = { x: 3, z: -3 };
  let furthest = 0;
  play(floor, owner, pet, planWalk(floor.grid, owner, goal), 8, (before, now) => {
    assert.ok(floor.isFree(now), `in the furniture at ${now.x}, ${now.z}`);
    assert.ok(between(before, now) < 0.12, 'moves smoothly');
    assert.ok(Math.abs(now.heading - before.heading) < 0.2, 'turns smoothly');
    assert.ok(Math.abs(now.speed - before.speed) < 0.15, 'speeds up and slows down');
    assert.ok(between(now, owner) > PERSONAL_SPACE - 0.15, 'keeps clear of the owner');
    furthest = Math.max(furthest, between(now, owner));
  });
  assert.ok(furthest < 3, `kept up, at most ${furthest} away`);
  assert.ok(between(pet.state, owner) < 2.3, 'ends beside the owner');
  assert.equal(pet.state.speed, 0);
  assert.ok(pet.state.rest > 1);
});

test('waits a moment before it sets off', () => {
  const { floor, owner, pet } = start();
  const at = { ...pet.state };
  const away = { x: -3, z: -4 };
  play(floor, owner, pet, [away], 0.25);
  assert.ok(between(at, pet.state) < 0.4);
  play(floor, owner, pet, [away], 1.5);
  assert.ok(between(at, pet.state) > 1);
});

test('steps aside when the owner walks straight at it', () => {
  const { floor, owner, pet } = start();
  const at = { x: pet.state.x, z: pet.state.z };
  const heading = Math.atan2(at.x - owner.x, at.z - owner.z);
  const past = { x: owner.x + Math.sin(heading) * 1.8, z: owner.z + Math.cos(heading) * 1.8 };
  play(floor, owner, pet, [past], 3, (_, now) => assert.ok(between(now, owner) > 0.6));
  assert.ok(between(pet.state, owner) >= PERSONAL_SPACE - 0.01);
});

test('comes over when the owner is suddenly somewhere else', () => {
  const { floor, owner, pet } = start();
  Object.assign(owner, { x: 3.5, z: -3.5 });
  play(floor, owner, pet, [], 6, (before, now) => assert.ok(between(before, now) < 0.12));
  assert.ok(between(pet.state, owner) < 2.7);
});

test('strolls near a still owner, naps, and wakes to follow', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { floor, owner, pet } = start(random);
  const at = { ...pet.state };
  let strolled = 0;
  play(floor, owner, pet, [], 90, (_, now) => {
    strolled = Math.max(strolled, between(at, now));
    assert.ok(between(now, owner) < 2.8);
    assert.ok(floor.isFree(now));
  });
  assert.ok(strolled > 0.7);
  assert.equal(pet.state.asleep, true);
  play(floor, owner, pet, [{ x: -3, z: -4 }], 4);
  assert.equal(pet.state.asleep, false);
  assert.ok(between(pet.state, owner) < 2.8);
});

test('with reduced motion it is simply beside the owner', () => {
  const { floor, owner, pet } = start();
  Object.assign(owner, { x: 3.5, z: -3.5 });
  pet.update(FRAME, owner, VIEW, floor, true);
  assert.ok(between(pet.state, owner) < 2.3);
  assert.equal(pet.state.speed, 0);
});

test('waits where furniture does not hide it from the camera', () => {
  const floor = room();
  for (const owner of [
    { x: -1.6, z: -1.6, heading: VIEW },
    { x: 0, z: -2, heading: 0 },
  ]) {
    const pet = createFollower(TEMPER, () => 0.5);
    pet.appear(owner, VIEW, floor);
    for (const away of [0.4, 0.8, 1.2]) {
      const towards = { x: Math.sin(VIEW) * away, z: Math.cos(VIEW) * away };
      assert.ok(floor.isFree({ x: pet.state.x + towards.x, z: pet.state.z + towards.z }));
    }
  }
});

test('sets off after the owner directly, not back to where the owner had been standing', () => {
  const floor = room();
  // The owner stands right at a cushion and leaves past the pet, which waits on that side.
  blockArea(floor.grid, { minX: -4.2, minZ: 2.6, maxX: -3, maxZ: 3.8 }, 0.35);
  const owner = { x: -3, z: 3.2, heading: Math.PI / 2 };
  const pet = createFollower(TEMPER, () => 0.5);
  pet.appear(owner, VIEW, floor);
  const from = { ...pet.state };
  let back = 0;
  play(floor, owner, pet, [{ x: 4, z: 3.2 }], 6, (_, now) => {
    back = Math.max(back, from.x - now.x);
  });
  assert.ok(back < 0.5, `went ${back.toFixed(2)} back`);
  assert.ok(between(pet.state, owner) < 2.5, 'and caught up');
});

test('sits down on its side of an owner who blocks the way instead of running on the spot', () => {
  const floor = room();
  // A corridor one body wide along x, with the owner stopping in the middle of it.
  blockArea(floor.grid, { minX: -5, minZ: 3.6, maxX: 5, maxZ: 5 }, 0.35);
  blockArea(floor.grid, { minX: -5, minZ: -5, maxX: 5, maxZ: 2.4 }, 0.35);
  const owner = { x: -2, z: 3, heading: Math.PI / 2 };
  const pet = createFollower(TEMPER, () => 0.5);
  pet.appear(owner, VIEW, floor);
  play(floor, owner, pet, [{ x: 1, z: 3 }], 4);
  let moved = 0;
  play(floor, owner, pet, [], 2, (before, now) => {
    moved += between(before, now);
  });
  assert.ok(moved < 0.05, 'settled');
  assert.ok(pet.state.rest > 1.5);
  assert.ok(Math.cos(pet.state.heading - VIEW) > 0.7, 'shows its face to the camera');
  assert.ok(pet.state.travelled < 6, `ran ${pet.state.travelled.toFixed(1)} for a 3 long walk`);
});

test('does not shake its head while the owner drives it along', () => {
  const { floor, owner, pet } = start();
  let flips = 0;
  let turned = 0;
  const ahead = { x: owner.x + Math.sin(VIEW) * 0.1, z: owner.z };
  const goal = { x: pet.state.x * 2 - ahead.x, z: pet.state.z * 2 - ahead.z };
  play(floor, owner, pet, [goal], 3, (before, now) => {
    const turn = now.heading - before.heading;
    if (Math.abs(turn) > 0.02 && turn * turned < 0) flips += 1;
    if (Math.abs(turn) > 0.02) turned = turn;
  });
  assert.ok(flips <= 4, `changed its mind ${flips} times`);
});
