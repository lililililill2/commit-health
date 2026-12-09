import assert from 'node:assert/strict';
import test from 'node:test';

import { blockArea, createFloorGrid, planWalk } from './floor-grid.ts';

const room = () => createFloorGrid({ minX: 0, minZ: 0, maxX: 10, maxZ: 10 }, 0.5);

/** True when the straight segment a→b passes through the rectangle. */
function crosses(a, b, box) {
  for (let t = 0; t <= 1; t += 0.01) {
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    if (x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ) return true;
  }
  return false;
}

test('an open floor is crossed in a straight line', () => {
  const path = planWalk(room(), { x: 1, z: 1 }, { x: 8, z: 8 });
  assert.equal(path.length, 1);
  assert.ok(Math.hypot(path[0].x - 8, path[0].z - 8) < 0.5);
});

test('the walk goes around furniture instead of through it', () => {
  const grid = room();
  const wall = { minX: 4, minZ: 0, maxX: 5, maxZ: 8 };
  blockArea(grid, wall, 0);
  const from = { x: 1, z: 2 };
  const path = planWalk(grid, from, { x: 8, z: 2 });
  assert.ok(path.length > 1);
  let at = from;
  for (const point of path) {
    assert.equal(crosses(at, point, wall), false);
    at = point;
  }
  assert.ok(Math.hypot(at.x - 8, at.z - 2) < 0.5);
});

test('the character stops beside an object rather than inside it', () => {
  const grid = room();
  const bed = { minX: 6, minZ: 6, maxX: 9, maxZ: 9 };
  blockArea(grid, bed, 0.5);
  const path = planWalk(grid, { x: 1, z: 1 }, { x: 7.5, z: 7.5 });
  const end = path.at(-1);
  assert.ok(end.x < 5.5 || end.z < 5.5);
  assert.ok(Math.hypot(end.x - 7.5, end.z - 7.5) < 3.5);
});

test('standing where it should already means no walk', () => {
  assert.deepEqual(planWalk(room(), { x: 3.2, z: 3.2 }, { x: 3.2, z: 3.2 }), []);
});
