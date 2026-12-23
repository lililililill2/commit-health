import assert from 'node:assert/strict';
import test from 'node:test';

import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';

import { mergeMeshes } from './merge-meshes.ts';

const meshes = (root) => {
  const found = [];
  root.traverse((object) => object.isMesh && found.push(object));
  return found;
};

test('merging a mesh keeps the parts hung under it in place', () => {
  // Like the desk chair: the seat is a child of the base, and the base merges with other metal.
  const room = new Group();
  const metal = new MeshStandardMaterial({ color: 0x5e7777 });
  const base = new Mesh(new BoxGeometry(), metal);
  base.position.set(2, 0, -3);
  const seat = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: 0x0b3a6b }));
  seat.position.set(0, 0.6, 0);
  base.add(seat);
  const radio = new Mesh(new BoxGeometry(), metal.clone());
  room.add(base, radio);

  mergeMeshes(room);
  room.updateMatrixWorld(true);

  assert.ok(meshes(room).includes(seat), 'the seat is still in the room');
  assert.deepEqual(seat.getWorldPosition(new Vector3()).toArray(), [2, 0.6, -3]);
  assert.equal(meshes(room).length, 2, 'the two metal meshes became one');
});

test('merging never changes a geometry another object still uses', () => {
  const geometry = new BoxGeometry().toNonIndexed();
  const before = Array.from(geometry.attributes.position.array);
  const material = new MeshStandardMaterial({ color: 0xffffff });
  const room = new Group();
  const first = new Mesh(geometry, material);
  first.position.set(3, 0, 0);
  const second = new Mesh(geometry, material);
  second.position.set(0, 2, 0);
  // A record object is merged on its own, so its mesh keeps the shared geometry.
  const record = new Group();
  record.name = 'record_meal_table';
  const kept = new Mesh(geometry, material);
  record.add(kept);
  room.add(first, second, record);

  mergeMeshes(room);

  assert.equal(kept.geometry, geometry);
  assert.deepEqual(Array.from(kept.geometry.attributes.position.array), before);
});

test('meshes of different layers or slots stay apart and merged meshes keep their tags', () => {
  const room = new Group();
  const wood = new MeshStandardMaterial({ color: 0x9a6b44 });
  const tagged = (layer, x, slot) => {
    const mesh = new Mesh(new BoxGeometry(), wood);
    mesh.position.x = x;
    Object.assign(mesh.userData, { layer, slot });
    room.add(mesh);
  };
  tagged('furniture', 0);
  tagged('furniture', 2);
  tagged('walls', 4);
  tagged('furniture', 6, 'desk');
  tagged('furniture', 8, 'desk');

  mergeMeshes(room);

  const tags = meshes(room)
    .map(({ userData }) => `${userData.layer} ${userData.slot ?? '-'}`)
    .sort();
  assert.deepEqual(tags, ['furniture -', 'furniture desk', 'walls -']);
});
