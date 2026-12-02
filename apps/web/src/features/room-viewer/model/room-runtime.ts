import {
  Box3,
  Matrix4,
  Mesh,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Camera,
  type PerspectiveCamera,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutlinePass } from 'three/examples/jsm/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { AvatarInstance } from '@/entities/profile';

import {
  ROOM_CAMERA,
  ROOM_ITEMS,
  isRoomItemKey,
  roomCameraDistance,
  wallOpacity,
  type RoomItemKey,
  type RoomItemStatus,
} from './room-config';

interface Wall {
  object: Object3D;
  normal: { x: number; z: number };
  opacity: number;
  /** Opacity last written to the materials, so unchanged walls are skipped. */
  applied: number;
}

const AVATAR_SCALE = 3.2;
const AVATAR_POSITION = new Vector3(0.6, 0, 1.6);
const TARGET = new Vector3(...ROOM_CAMERA.target);
/** Camera zoom while a record object is focused. */
const FOCUS_ZOOM = 1.75;
/**
 * The room never moves, so its shadows are redrawn every frame only while something changes
 * (walls fading, the camera gliding); otherwise every 4th frame keeps up with the character.
 */
const SHADOW_EVERY_FRAMES = 4;
/** The glow is blurred anyway, so its passes run at a fraction of the canvas resolution. */
const OUTLINE_SCALE = 0.5;

/** An outline pass whose buffers stay at OUTLINE_SCALE of the size the composer gives it. */
function scaledOutline(width: number, height: number, scene: Scene, camera: Camera) {
  const pass = new OutlinePass(new Vector2(width, height), scene, camera);
  const setSize = pass.setSize.bind(pass);
  pass.setSize = (nextWidth: number, nextHeight: number) =>
    setSize(
      Math.max(1, Math.round(nextWidth * OUTLINE_SCALE)),
      Math.max(1, Math.round(nextHeight * OUTLINE_SCALE)),
    );
  return pass;
}
/** One timeline drives the camera and the record panel so they start and stop together. */
export const FOCUS_DURATION_MS = 700;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

interface OrbitTarget {
  target: Vector3;
}

export const isShown = (object: Object3D | null) => {
  for (let node = object; node; node = node.parent) if (!node.visible) return false;
  return true;
};

export function itemKeyOf(object: Object3D | null): RoomItemKey | null {
  for (let node = object; node; node = node.parent)
    if (isRoomItemKey(node.userData.key)) return node.userData.key;
  return null;
}

const isOwner = (node: Object3D) =>
  node.name.startsWith('wall_') || node.name.startsWith('record_');

/** The wall or record object a mesh belongs to (it fades or glows as one), else the room. */
const ownerOf = (object: Object3D, room: Object3D) => {
  for (let node: Object3D | null = object.parent; node && node !== room; node = node.parent)
    if (isOwner(node)) return node;
  return room;
};

const materialKey = (material: MeshStandardMaterial, geometry: BufferGeometry) =>
  [
    material.color?.getHexString(),
    material.emissive?.getHexString(),
    material.emissiveIntensity,
    material.roughness,
    material.metalness,
    material.map?.uuid,
    material.transparent,
    material.opacity,
    material.side,
    Object.keys(geometry.attributes).sort().join(','),
  ].join('|');

/**
 * Merges meshes that share a material within each wall, each record object and the rest of
 * the room: about 120 draw calls become a few dozen, so the shadow map and both outline
 * passes redraw far less every frame. Clicks and glows still work per wall or record object.
 */
function mergeMeshes(room: Object3D) {
  if (room.userData.merged) return;
  room.userData.merged = true;
  room.updateMatrixWorld(true);
  const groups = new Map<string, { owner: Object3D; material: Material; meshes: Mesh[] }>();
  room.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const owner = ownerOf(mesh, room);
    const key = `${owner.uuid}|${materialKey(mesh.material as MeshStandardMaterial, mesh.geometry)}`;
    const group = groups.get(key) ?? { owner, material: mesh.material, meshes: [] };
    group.meshes.push(mesh);
    groups.set(key, group);
  });
  for (const { owner, material, meshes } of groups.values()) {
    if (meshes.length < 2) continue;
    const toOwner = new Matrix4().copy(owner.matrixWorld).invert();
    const indexed = meshes.every((mesh) => mesh.geometry.index);
    const geometries = meshes.map((mesh) => {
      const geometry = indexed ? mesh.geometry.clone() : mesh.geometry.toNonIndexed();
      return geometry.applyMatrix4(new Matrix4().multiplyMatrices(toOwner, mesh.matrixWorld));
    });
    const merged = mergeGeometries(geometries);
    for (const geometry of geometries) geometry.dispose();
    if (!merged) continue;
    for (const mesh of meshes) mesh.removeFromParent();
    owner.add(new Mesh(merged, material));
  }
}

/**
 * Mutable three.js state for the room, kept outside React: walls, outlines, labels, the
 * character and hover. React only calls these methods from effects and the frame loop.
 */
export function createRoomRuntime() {
  const walls: Wall[] = [];
  const items = new Map<RoomItemKey, { object: Object3D; top: Vector3 }>();
  const labels: Partial<Record<RoomItemKey, HTMLElement | null>> = {};
  let passes: { composer: EffectComposer; todo: OutlinePass; hot: OutlinePass } | null = null;
  let character: AvatarInstance | null = null;
  let hovered: RoomItemKey | null = null;
  let firstFrame = true;
  let focused: RoomItemKey | null = null;
  let controls: OrbitTarget | null = null;
  // Focus timeline: target, zoom and "amount" (0 = whole room, 1 = focused) move together.
  const fromTarget = TARGET.clone();
  const toTarget = TARGET.clone();
  let fromZoom = 1;
  let toZoom = 1;
  let fromAmount = 0;
  let toAmount = 0;
  let amount = 0;
  // Milliseconds of rendered frames since the focus changed (not wall-clock time).
  let elapsedMs = 0;
  let animating = false;
  let onAmount: ((amount: number) => void) | null = null;
  let renderer: WebGLRenderer | null = null;
  let frameCount = 0;
  let width = 1;
  let height = 1;
  const view = new Vector3();
  const screen = new Vector3();

  return {
    get hovered() {
      return hovered;
    },
    /** Returns true when the hovered object changed. */
    hover(key: RoomItemKey | null) {
      const changed = hovered !== key;
      hovered = key;
      return changed;
    },
    setLabel(key: RoomItemKey, element: HTMLElement | null) {
      labels[key] = element;
    },
    setControls(next: OrbitTarget | null) {
      controls = next;
    },
    /** Eases the camera toward a record object (null returns to the whole room). */
    focus(key: RoomItemKey | null, camera: PerspectiveCamera) {
      if (key === focused) return;
      focused = key;
      const item = key ? items.get(key) : undefined;
      fromTarget.copy(controls?.target ?? TARGET);
      if (item) item.object.getWorldPosition(toTarget).setY(0.9);
      else toTarget.copy(TARGET);
      fromZoom = camera.zoom;
      toZoom = key ? FOCUS_ZOOM : 1;
      fromAmount = amount;
      toAmount = key ? 1 : 0;
      elapsedMs = 0;
      animating = true;
    },
    /** Called every animation frame with the focus amount (0–1) while the camera moves. */
    onFocusAmount(listener: ((amount: number) => void) | null) {
      onAmount = listener;
    },

    attachRoom(scene: Object3D) {
      walls.length = 0;
      items.clear();
      mergeMeshes(scene);
      scene.traverse((object) => {
        const mesh = object as Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
        if (object.name.startsWith('wall_')) {
          const n = object.userData.n as { x: number; z: number } | undefined;
          // Each wall fades on its own, so it gets its own materials.
          object.traverse((child) => {
            const wallMesh = child as Mesh;
            if (wallMesh.isMesh && !wallMesh.userData.ownMaterial) {
              const material = (wallMesh.material as Material).clone();
              material.userData.baseOpacity = material.opacity;
              wallMesh.material = material;
              wallMesh.userData.ownMaterial = true;
            }
          });
          if (n) walls.push({ object, normal: { x: n.x, z: n.z }, opacity: 1, applied: -1 });
        }
        if (object.name.startsWith('record_') && isRoomItemKey(object.userData.key)) {
          const box = new Box3().setFromObject(object);
          items.set(object.userData.key, {
            object,
            top: new Vector3(
              (box.min.x + box.max.x) / 2,
              box.max.y + 0.35,
              (box.min.z + box.max.z) / 2,
            ),
          });
        }
      });
    },

    setupComposer(gl: WebGLRenderer, scene: Scene, camera: Camera) {
      renderer = gl;
      gl.shadowMap.autoUpdate = false;
      gl.shadowMap.needsUpdate = true;
      const composer = new EffectComposer(gl);
      composer.addPass(new RenderPass(scene, camera));
      const todo = scaledOutline(width, height, scene, camera);
      Object.assign(todo, { edgeStrength: 2.2, edgeGlow: 0.8, edgeThickness: 1.6 });
      todo.visibleEdgeColor.set(0x7fd0df);
      todo.hiddenEdgeColor.set(0x000000);
      const hot = scaledOutline(width, height, scene, camera);
      Object.assign(hot, { edgeStrength: 4, edgeGlow: 0.4, edgeThickness: 1.2 });
      hot.visibleEdgeColor.set(0x397ea9);
      hot.hiddenEdgeColor.set(0x000000);
      composer.addPass(todo);
      composer.addPass(hot);
      composer.addPass(new OutputPass());
      composer.setPixelRatio(gl.getPixelRatio());
      composer.setSize(width, height);
      passes = { composer, todo, hot };
      return () => {
        composer.dispose();
        passes = null;
        gl.shadowMap.autoUpdate = true;
        renderer = null;
      };
    },

    /** Keeps the whole room in frame for the canvas size; the horizontal angle is kept. */
    resize(nextWidth: number, nextHeight: number, camera: Camera, pixelRatio: number) {
      width = Math.max(nextWidth, 1);
      height = Math.max(nextHeight, 1);
      passes?.composer.setPixelRatio(pixelRatio);
      passes?.composer.setSize(width, height);
      const direction = camera.position.clone().sub(TARGET);
      if (direction.lengthSq() < 1e-6) direction.set(...ROOM_CAMERA.direction);
      camera.position
        .copy(TARGET)
        .addScaledVector(direction.normalize(), roomCameraDistance(width / height));
      camera.lookAt(TARGET);
    },

    setCharacter(next: AvatarInstance | null) {
      character = next;
      if (renderer) renderer.shadowMap.needsUpdate = true;
      if (!next) return;
      next.object.scale.setScalar(AVATAR_SCALE);
      next.object.position.copy(AVATAR_POSITION);
      next.object.rotation.y = Math.PI / 4;
      next.object.traverse((object) => {
        object.castShadow = true;
      });
    },

    frame(
      camera: Camera,
      elapsed: number,
      delta: number,
      statuses: Partial<Record<RoomItemKey, RoomItemStatus>>,
      reducedMotion: boolean,
    ) {
      // Move the orbit target and zoom along the focus timeline; OrbitControls keeps the
      // camera's angle around the target, so the camera glides toward the object.
      let changed = animating || firstFrame;
      if (animating) {
        const perspective = camera as PerspectiveCamera;
        // Count at most 50ms per frame: when opening the panel stalls the page, the motion
        // continues from where it was instead of jumping straight to the end.
        elapsedMs += Math.min(delta, 0.05) * 1000;
        const progress = reducedMotion ? 1 : Math.min(1, elapsedMs / FOCUS_DURATION_MS);
        const eased = easeInOutCubic(progress);
        controls?.target.lerpVectors(fromTarget, toTarget, eased);
        perspective.zoom = fromZoom + (toZoom - fromZoom) * eased;
        perspective.updateProjectionMatrix();
        amount = fromAmount + (toAmount - fromAmount) * eased;
        animating = progress < 1;
        onAmount?.(amount);
      }

      view
        .copy(camera.position)
        .sub(controls?.target ?? TARGET)
        .setY(0)
        .normalize();
      for (const wall of walls) {
        const goal = wallOpacity(wall.normal, view);
        // The first frame snaps so the room never opens behind a fading wall.
        wall.opacity =
          reducedMotion || firstFrame ? goal : wall.opacity + (goal - wall.opacity) * 0.22;
        if (Math.abs(wall.opacity - wall.applied) < 0.001) continue;
        wall.applied = wall.opacity;
        changed = true;
        wall.object.visible = wall.opacity > 0.02;
        wall.object.traverse((child) => {
          const mesh = child as Mesh;
          if (!mesh.isMesh) return;
          const material = mesh.material as Material;
          const base = (material.userData.baseOpacity as number | undefined) ?? 1;
          material.transparent = wall.opacity < 0.999 || base < 1;
          material.opacity = base * wall.opacity;
          material.depthWrite = wall.opacity > 0.95;
        });
      }

      const todo: Object3D[] = [];
      const hot: Object3D[] = [];
      for (const key of Object.keys(ROOM_ITEMS) as RoomItemKey[]) {
        const item = items.get(key);
        const label = labels[key];
        if (!item) continue;
        if (hovered === key) hot.push(item.object);
        else if (statuses[key] === 'todo' && isShown(item.object)) todo.push(item.object);
        if (!label) continue;
        screen.copy(item.top).project(camera);
        const known = statuses[key] === 'todo' || statuses[key] === 'done';
        const visible =
          known &&
          isShown(item.object) &&
          screen.z < 1 &&
          hovered !== key &&
          (focused === null || focused === key);
        label.style.transform = `translate(${((screen.x + 1) / 2) * width}px, ${((1 - screen.y) / 2) * height}px) translate(-50%, -100%)`;
        label.style.opacity = visible ? '1' : '0';
      }
      if (walls.length) firstFrame = false;
      frameCount += 1;
      if (renderer && (changed || (character && frameCount % SHADOW_EVERY_FRAMES === 0)))
        renderer.shadowMap.needsUpdate = true;
      character?.update(Math.min(delta, 0.05));
      if (!passes) return;
      passes.todo.selectedObjects = todo;
      passes.hot.selectedObjects = hot;
      // An outline pass with nothing selected would still cost a full-screen copy.
      passes.todo.enabled = todo.length > 0;
      passes.hot.enabled = hot.length > 0;
      passes.todo.edgeStrength = reducedMotion
        ? 2.4
        : 1.6 + 1.2 * (0.5 + 0.5 * Math.sin(elapsed * 1.8));
      passes.composer.render(delta);
    },
  };
}

export type RoomRuntime = ReturnType<typeof createRoomRuntime>;
