import assert from 'node:assert/strict';
import test from 'node:test';

import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Scene } from 'three';

import { CLEAR_AIR, buildWorld } from './room-world.ts';

/** Three trees sharing one model, and a pond lying on the ground (y -0.5). */
function world(settings) {
  const piece = new Group();
  const tree = new BoxGeometry(1, 4, 1);
  const wood = new MeshStandardMaterial({ color: 0x8a5a38 });
  for (const x of [-12, 12, 20]) {
    const mesh = new Mesh(tree, wood);
    mesh.position.set(x, 1.5, 0);
    piece.add(mesh);
  }
  const pond = new Mesh(new BoxGeometry(4, 0.02, 4), wood);
  pond.position.set(0, -0.49, 14);
  piece.add(pond);
  piece.userData = settings;
  return piece;
}
const enter = (piece, scene, still) => {
  const built = buildWorld(piece, still);
  built.enter(scene);
  return built;
};
const models = (scene) => scene.children[0].children;
const isShadow = (mesh) => mesh.material.stencilWrite;

test('copies of a model are drawn at once and only standing things cast a ground shadow', () => {
  const scene = new Scene();
  enter(world({ ground: '#88cc66' }), scene, false);
  const drawn = models(scene).filter((mesh) => mesh.isInstancedMesh);
  const counts = (list) => list.map((mesh) => mesh.count).sort();
  assert.deepEqual(counts(drawn.filter((mesh) => !isShadow(mesh))), [1, 3]);
  assert.deepEqual(counts(drawn.filter(isShadow)), [3]);
  const shadow = drawn.find(isShadow);
  shadow.computeBoundingBox();
  const { min, max } = shadow.boundingBox;
  assert.ok(max.y - min.y < 1e-6 && min.y > -0.5, 'the shadow lies flat, just above the ground');
});

test('the haze starts behind the room, and leaving the world clears the scene', () => {
  const scene = new Scene();
  const built = enter(world({ ground: '#ffffff' }), scene, false);
  built.setDistance(38);
  assert.ok(scene.fog.near > 38 + 6);
  assert.ok(scene.background.r <= 1);
  const { fog } = scene;
  built.leave();
  assert.equal(scene.children.length, 0);
  assert.equal(scene.fog, fog, 'the same haze stays, so no shader is compiled again');
  assert.deepEqual([fog.near, fog.far], CLEAR_AIR.slice(1));
  assert.equal(scene.background, null);
});

test('a floating world has no ground, and nothing falls when motion is reduced', () => {
  const scene = new Scene();
  const fall = { color: '#ffffff', size: 0.1, count: 5, speed: 1 };
  enter(world({ sky: '#171a3d', fall }), scene, true);
  assert.equal(scene.fog, null);
  assert.equal(models(scene).length, 2);
  const moving = new Scene();
  enter(world({ sky: '#171a3d', fall }), moving, false).frame(0.05);
  assert.equal(models(moving).length, 3);
});
