import {
  Box3,
  Vector3,
  type Camera,
  type Material,
  type Mesh,
  type Object3D,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';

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
import { blockArea, createFloorGrid, planWalk, type FloorGrid } from './floor-grid';
import { mergeMeshes } from './merge-meshes';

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
/** Walking speed in room units per second. */
const WALK_SPEED = 2.4;
/** Floor cells for finding a way around furniture, and the room kept around the body. */
const FLOOR_CELL = 0.2;
const BODY_MARGIN = 0.35;
/** Meshes lower than this are walked over (rugs), higher than this are walked under. */
const STEP_HEIGHT = 0.15;
const HEAD_HEIGHT = 1.6;
/** Hip height of the character model once its `sit` clip has lowered it (model units). */
const SEATED_HIP = 0.026;

/** Marks where furniture stands, from the meshes before they are merged together. */
function mapFloor(room: Object3D): FloorGrid | null {
  room.updateMatrixWorld(true);
  const boxes: Box3[] = [];
  room.traverse((object) => {
    if ((object as Mesh).isMesh) boxes.push(new Box3().setFromObject(object));
  });
  if (!boxes.length) return null;
  const bounds = boxes.reduce((all, box) => all.union(box), new Box3());
  // The character stands on the floor surface; the slab under it is thicker than a rug.
  const floorY = AVATAR_POSITION.y;
  const roomArea = (bounds.max.x - bounds.min.x) * (bounds.max.z - bounds.min.z);
  const grid = createFloorGrid(
    { minX: bounds.min.x, minZ: bounds.min.z, maxX: bounds.max.x, maxZ: bounds.max.z },
    FLOOR_CELL,
  );
  for (const box of boxes) {
    const area = (box.max.x - box.min.x) * (box.max.z - box.min.z);
    // Skip the floor and anything as wide as the room; they are not in the way.
    if (box.max.y < floorY + STEP_HEIGHT || box.min.y > floorY + HEAD_HEIGHT) continue;
    if (area > roomArea * 0.4) continue;
    blockArea(
      grid,
      { minX: box.min.x, minZ: box.min.z, maxX: box.max.x, maxZ: box.max.z },
      BODY_MARGIN,
    );
  }
  return grid;
}
/** Camera zoom while a record object is focused. */
const FOCUS_ZOOM = 1.75;
/**
 * The room never moves, so its shadows are redrawn every frame only while something changes
 * (walls fading, the camera gliding); otherwise every 4th frame keeps up with the character.
 */
const SHADOW_EVERY_FRAMES = 4;
/**
 * Record objects hung on a wall (the condition mirror) would fade out with it when the room
 * turns; moving them to the room root keeps them visible and clickable.
 */
function detachRecordsFromWalls(room: Object3D) {
  const hung: Object3D[] = [];
  room.traverse((object) => {
    if (!object.name.startsWith('record_')) return;
    for (let node = object.parent; node && node !== room; node = node.parent)
      if (node.name.startsWith('wall_')) {
        hung.push(object);
        return;
      }
  });
  for (const object of hung) room.attach(object);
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

/**
 * Mutable three.js state for the room, kept outside React: walls, labels, the
 * character and hover. React only calls these methods from effects and the frame loop.
 */
export function createRoomRuntime() {
  const walls: Wall[] = [];
  const items = new Map<RoomItemKey, { object: Object3D; top: Vector3; seat: Vector3 }>();
  const labels: Partial<Record<RoomItemKey, HTMLElement | null>> = {};
  let character: AvatarInstance | null = null;
  let floor: FloorGrid | null = null;
  // Turning points still to walk through; empty while the character stands still.
  const route: Vector3[] = [];
  let faceTo: Vector3 | null = null;
  // Object the character should sit on once it gets there, and where it stood before sitting.
  let sitOn: RoomItemKey | null = null;
  let seated: { key: RoomItemKey; standAt: Vector3; rotation: number } | null = null;
  const step = new Vector3();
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
      // The character walks over to the object and stays there after the panel closes.
      if (item && character) {
        const at = character.object.position;
        const goal = { x: item.top.x, z: item.top.z };
        route.length = 0;
        if (floor)
          for (const point of planWalk(floor, { x: at.x, z: at.z }, goal))
            route.push(new Vector3(point.x, at.y, point.z));
        faceTo = item.top.clone().setY(at.y);
      }
    },
    /** Sits the character on an object once it has walked there (null stands it back up). */
    sit(key: RoomItemKey | null) {
      sitOn = key;
      if (!key && seated && character) {
        character.object.position.copy(seated.standAt);
        character.object.rotation.y = seated.rotation;
        character.play('idle');
        seated = null;
        if (renderer) renderer.shadowMap.needsUpdate = true;
      }
    },
    /** Called every animation frame with the focus amount (0–1) while the camera moves. */
    onFocusAmount(listener: ((amount: number) => void) | null) {
      onAmount = listener;
    },

    attachRoom(scene: Object3D) {
      walls.length = 0;
      items.clear();
      detachRecordsFromWalls(scene);
      floor = mapFloor(scene);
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
          const center = { x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2 };
          items.set(object.userData.key, {
            object,
            top: new Vector3(center.x, box.max.y + 0.35, center.z),
            // The object's origin is the middle of its main piece (a candle can widen the box).
            seat: object
              .getWorldPosition(new Vector3())
              .setY(box.max.y - SEATED_HIP * AVATAR_SCALE),
          });
        }
      });
    },

    /** Takes over shadow-map updates so the static room is not redrawn into it every frame. */
    setRenderer(gl: WebGLRenderer) {
      renderer = gl;
      gl.shadowMap.autoUpdate = false;
      gl.shadowMap.needsUpdate = true;
      return () => {
        gl.shadowMap.autoUpdate = true;
        renderer = null;
      };
    },

    /** Keeps the whole room in frame for the canvas size; the horizontal angle is kept. */
    resize(nextWidth: number, nextHeight: number, camera: Camera) {
      width = Math.max(nextWidth, 1);
      height = Math.max(nextHeight, 1);
      const direction = camera.position.clone().sub(TARGET);
      if (direction.lengthSq() < 1e-6) direction.set(...ROOM_CAMERA.direction);
      camera.position
        .copy(TARGET)
        .addScaledVector(direction.normalize(), roomCameraDistance(width / height));
      camera.lookAt(TARGET);
    },

    setCharacter(next: AvatarInstance | null) {
      character = next;
      seated = null;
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

      for (const key of Object.keys(ROOM_ITEMS) as RoomItemKey[]) {
        const item = items.get(key);
        const label = labels[key];
        if (!item) continue;
        if (!label) continue;
        screen.copy(item.top).project(camera);
        const known = statuses[key] === 'todo' || statuses[key] === 'done';
        const visible =
          known &&
          isShown(item.object) &&
          screen.z < 1 &&
          hovered !== key &&
          seated?.key !== key &&
          (focused === null || focused === key);
        label.style.transform = `translate(${((screen.x + 1) / 2) * width}px, ${((1 - screen.y) / 2) * height}px) translate(-50%, -100%)`;
        label.style.opacity = visible ? '1' : '0';
      }
      if (walls.length) firstFrame = false;
      frameCount += 1;
      if (character && route.length) {
        const body = character.object;
        let move = reducedMotion ? Infinity : WALK_SPEED * Math.min(delta, 0.05);
        // Walk through as many turning points as this frame's distance reaches.
        while (route.length && move > 0) {
          step.copy(route[0]).sub(body.position).setY(0);
          const distance = step.length();
          if (distance <= move) {
            body.position.copy(route[0]);
            route.shift();
            move -= distance;
          } else {
            body.position.addScaledVector(step.normalize(), move);
            move = 0;
          }
        }
        if (route.length) character.play('walk');
        else {
          character.play('idle');
          if (faceTo) step.copy(faceTo).sub(body.position).setY(0);
        }
        changed = true;
      }
      if (character && faceTo) {
        // Turn smoothly toward where it is going, then toward the object on arrival.
        const goal = Math.atan2(step.x, step.z);
        const body = character.object;
        let turn = goal - body.rotation.y;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        body.rotation.y += reducedMotion ? turn : turn * Math.min(1, delta * 10);
        if (!route.length && Math.abs(turn) < 0.01) faceTo = null;
      }
      const seat = sitOn ? items.get(sitOn)?.seat : undefined;
      if (character && seat && sitOn && !seated && !route.length) {
        // Arrived: settle onto the object facing the camera, so the face shows.
        const body = character.object;
        seated = { key: sitOn, standAt: body.position.clone(), rotation: body.rotation.y };
        body.position.copy(seat);
        body.rotation.y = Math.atan2(camera.position.x - seat.x, camera.position.z - seat.z);
        faceTo = null;
        character.play('sit');
        changed = true;
      }
      if (renderer && (changed || (character && frameCount % SHADOW_EVERY_FRAMES === 0)))
        renderer.shadowMap.needsUpdate = true;
      character?.update(Math.min(delta, 0.05));
    },
  };
}

export type RoomRuntime = ReturnType<typeof createRoomRuntime>;
