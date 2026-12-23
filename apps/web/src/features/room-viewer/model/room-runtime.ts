import {
  Box3,
  Vector3,
  type Camera,
  type Material,
  type Mesh,
  type Object3D,
  type MeshStandardMaterial,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from 'three';

import type { AvatarInstance } from '@/entities/profile';
import type { RoomSlot } from '@/entities/room-design';

import {
  ROOM_CAMERA,
  ROOM_ITEMS,
  isRoomItemKey,
  roomCameraDistance,
  wallOpacity,
  type RoomItemKey,
  type RoomItemStatus,
} from './room-config';
import {
  blockArea,
  canWalkStraight,
  createFloorGrid,
  isFree,
  planWalk,
  type FloorGrid,
  type FloorPoint,
} from './floor-grid';
import { mergeMeshes } from './merge-meshes';
import { createRoomPet, type RoomPet } from './room-pet';
import { triangleBoxes, type RoomPieces } from './room-pieces';
import { worldOf, type RoomWorld } from './room-world';

/** Parts of the room the shop can keep clear or fade while previewing goods. */
export type RoomLayer = 'character' | 'furniture' | 'walls';
const LAYERS: readonly RoomLayer[] = ['character', 'furniture', 'walls'];
/** Opacity of the parts the previewed goods do not change. */
const FADED = 0.28;
/** Camera zoom and aim height while the shop shows the character from the front. */
const CLOSE_UP_ZOOM = 3.6;
const CLOSE_UP_HEIGHT = 0.95;
const UP = new Vector3(0, 1, 0);
/** Horizontal angle the room opens at; leaving the close-up turns back to it. */
const HOME_AZIMUTH = Math.atan2(ROOM_CAMERA.direction[0], ROOM_CAMERA.direction[2]);

export interface RoomShowcase {
  /** Layers shown clearly; the others fade. */
  clear: readonly RoomLayer[];
  /** Turns the camera to the character's front and zooms in. */
  closeUp: boolean;
}

/** Sets a material's opacity as a share of its own, keeping it opaque at full strength. */
function fadeMaterial(material: Material, amount: number) {
  const base = (material.userData.baseOpacity as number | undefined) ?? 1;
  const transparent = amount < 0.999 || base < 1;
  if (material.transparent !== transparent) {
    material.transparent = transparent;
    material.needsUpdate = true;
  }
  material.opacity = base * amount;
  material.depthWrite = amount > 0.95;
}

/** Furniture is a record object or a piece the room exporter gave a height; the rest is the shell. */
function isFurniture(object: Object3D) {
  for (let node: Object3D | null = object; node; node = node.parent)
    if (node.name.startsWith('record_') || node.userData.h != null || node.userData.key)
      return true;
  return false;
}

interface Wall {
  object: Object3D;
  /** Side of the wall that faces the room: 1 or -1 along its own z axis. */
  inner: number;
  normal: { x: number; z: number };
  opacity: number;
  /** Opacity last written to the materials, so unchanged walls are skipped. */
  applied: number;
}

const AVATAR_SCALE = 3.2;
/** Space between the top of the character's head and its name tag (world units). */
const TAG_GAP = 0.35;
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

/** Record objects whose furniture a shop design can replace. */
const RECORD_OF: Partial<Record<RoomSlot, RoomItemKey>> = {
  bed: 'sleep',
  coffee: 'caffeine',
  table: 'meal',
};
/** Where the inner face of a wall lies from its middle, just past its surface. */
const WALL_FACE = 0.131;

/** Where the shop's panel pushes the middle of the view to, in pixels left and up. */
export type ViewShift = (width: number, height: number) => readonly [number, number];

/** Something standing in the room, and the part of the room it belongs to. */
interface Obstacle {
  box: Box3;
  slot?: string;
}

/** Everything in the room, from the meshes before they are merged together. */
function obstaclesOf(room: Object3D): Obstacle[] {
  room.updateMatrixWorld(true);
  const found: Obstacle[] = [];
  room.traverse((object) => {
    if ((object as Mesh).isMesh)
      found.push({
        box: new Box3().setFromObject(object),
        slot: object.userData.slot as string | undefined,
      });
  });
  return found;
}

/** Marks where furniture stands. */
function mapFloor(bounds: Box3, boxes: Iterable<Box3>): FloorGrid {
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

/** Box around the parts of an object that show (furniture a design replaced is hidden). */
function shownBox(object: Object3D) {
  const box = new Box3();
  object.updateWorldMatrix(true, true);
  object.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
  });
  return box;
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
  // The name tag above the character's head: it follows the head bone, plus how far the top of
  // the head (or hair) sits above that bone.
  let characterLabel: HTMLElement | null = null;
  let headBone: Object3D | null = null;
  let headTop = 0;
  const head = new Vector3();
  let floor: FloorGrid | null = null;
  // Shop designs: the room's own meshes by slot, what is in their place, and the obstacles the
  // way around the furniture is worked out from.
  const ownParts = new Map<string, Mesh[]>();
  const worn = new Map<RoomSlot, { piece: Object3D; takeOff: () => void }>();
  let obstacles: Obstacle[] = [];
  const bounds = new Box3();
  let world: RoomWorld | null = null;
  let pet: RoomPet | null = null;
  // What the pet asks about the floor as it is furnished now.
  const petFloor = {
    isFree: (point: FloorPoint) => !floor || isFree(floor, point),
    isStraight: (from: FloorPoint, to: FloorPoint) => !floor || canWalkStraight(floor, from, to),
    plan: (from: FloorPoint, to: FloorPoint) => (floor ? planWalk(floor, from, to) : [to]),
  };
  let distance = 0;
  // The view moves aside while the shop's panel covers part of it.
  let shiftGoal: ViewShift | null = null;
  const shift = { x: 0, y: 0, size: '' };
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
  // Shop preview: materials per layer (walls fade with their own materials), and how clear
  // each layer is now and should become.
  const layerMaterials: Record<Exclude<RoomLayer, 'walls'> | 'floor', Material[]> = {
    character: [],
    furniture: [],
    floor: [],
  };
  const layerGoal: Record<RoomLayer, number> = { character: 1, furniture: 1, walls: 1 };
  const layerAmount: Record<RoomLayer, number> = { character: 1, furniture: 1, walls: 1 };
  let browsing = false;
  let closeUp = false;
  let showcaseMoving = false;
  const offset = new Vector3();
  const aim = new Vector3();

  /** Where each record object's label floats and where the character sits on it. */
  function measureItems() {
    for (const item of items.values()) {
      const box = shownBox(item.object);
      item.top.set((box.min.x + box.max.x) / 2, box.max.y + 0.35, (box.min.z + box.max.z) / 2);
      // The object's origin is the middle of its main piece (a candle can widen the box).
      item.object.getWorldPosition(item.seat).setY(box.max.y - SEATED_HIP * AVATAR_SCALE);
    }
  }

  function remapFloor() {
    if (!obstacles.length) return;
    const boxes = obstacles
      .filter(({ slot }) => !slot || !worn.has(slot as RoomSlot))
      .map(({ box }) => box);
    for (const [slot, { piece }] of worn)
      if (slot !== 'world' && slot !== 'wall' && slot !== 'floor' && slot !== 'pet')
        boxes.push(...triangleBoxes(piece));
    floor = mapFloor(bounds, boxes);
  }

  /** Covers the inside of every wall and paints its edges; returns how to undo it. */
  function coverWalls(piece: Object3D) {
    const paint = (piece.userData.paint ?? {}) as Record<string, string>;
    const undo = walls.map((wall) => {
      const cover = piece.clone(true);
      cover.position.z = wall.inner * WALL_FACE;
      if (wall.inner < 0) cover.rotation.y = Math.PI;
      const materials: Material[] = [];
      cover.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh) return;
        // Each wall fades on its own.
        mesh.material = (mesh.material as Material).clone();
        materials.push(mesh.material);
      });
      const painted: { material: MeshStandardMaterial; own: number }[] = [];
      wall.object.traverse((object) => {
        const material = (object as Mesh).material as MeshStandardMaterial | undefined;
        const color = material && paint[material.userData.part as string];
        if (!color) return;
        painted.push({ material, own: material.color.getHex() });
        material.color.set(color);
      });
      wall.object.add(cover);
      wall.applied = -1;
      return () => {
        cover.removeFromParent();
        for (const material of materials) material.dispose();
        for (const { material, own } of painted) material.color.setHex(own);
      };
    });
    return () => undo.forEach((each) => each());
  }

  /** Stands a design's furniture in the room; with its record object, so it can be pressed. */
  function placePiece(slot: RoomSlot, piece: Object3D, room: Object3D) {
    const key = RECORD_OF[slot];
    room.add(piece);
    if (key) items.get(key)?.object.attach(piece);
    return () => {
      piece.removeFromParent();
      piece.position.set(0, 0, 0);
      piece.quaternion.identity();
      piece.scale.set(1, 1, 1);
    };
  }

  return {
    get hovered() {
      return hovered;
    },
    /** True while the shop previews goods: record objects are not hovered or opened then. */
    get browsing() {
      return browsing;
    },
    /** Returns true when the hovered object changed. */
    hover(next: RoomItemKey | null) {
      const key = browsing ? null : next;
      const changed = hovered !== key;
      hovered = key;
      return changed;
    },
    setLabel(key: RoomItemKey, element: HTMLElement | null) {
      labels[key] = element;
    },
    setCharacterLabel(element: HTMLElement | null) {
      characterLabel = element;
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
    /** Shop preview: fades the layers the goods do not change (null shows the room as usual). */
    showcase(next: RoomShowcase | null) {
      browsing = next !== null;
      for (const layer of LAYERS)
        layerGoal[layer] = !next || next.clear.includes(layer) ? 1 : FADED;
      const nextCloseUp = Boolean(next?.closeUp);
      if (nextCloseUp !== closeUp) showcaseMoving = true;
      closeUp = nextCloseUp;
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
      if (!scene.userData.merged) {
        // The exporter marks whole pieces of furniture with the slot a design replaces.
        scene.traverse((object) => {
          object.userData.slot ??= object.parent?.userData.slot;
          if ((object as Mesh).isMesh)
            object.userData.layer = isFurniture(object) ? 'furniture' : 'floor';
        });
        // Kept with the room: once merged, one mesh can hold several pieces.
        scene.userData.obstacles = obstaclesOf(scene);
      }
      obstacles = scene.userData.obstacles as Obstacle[];
      bounds.makeEmpty();
      for (const { box } of obstacles) bounds.union(box);
      mergeMeshes(scene);
      ownParts.clear();
      scene.traverse((object) => {
        const slot = object.userData.slot as string | undefined;
        if (slot && (object as Mesh).isMesh)
          ownParts.set(slot, [...(ownParts.get(slot) ?? []), object as Mesh]);
      });
      layerMaterials.furniture = [];
      layerMaterials.floor = [];
      const copies = new Map<string, Material>();
      scene.traverse((object) => {
        const mesh = object as Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          // Walls get their own materials below; the rest gets one copy per layer, so the
          // shop can fade furniture without fading the floor that shares its material.
          const layer = mesh.userData.layer as 'furniture' | 'floor' | undefined;
          let inWall = false;
          for (let node: Object3D | null = mesh; node; node = node.parent)
            if (node.name.startsWith('wall_')) inWall = true;
          if (layer && !inWall && !Array.isArray(mesh.material)) {
            if (!mesh.userData.layerMaterial) {
              const source = mesh.material as Material;
              const key = `${layer}|${source.uuid}`;
              let copy = copies.get(key);
              if (!copy) {
                copy = source.clone();
                copy.userData.baseOpacity = source.opacity;
                copies.set(key, copy);
              }
              mesh.material = copy;
              mesh.userData.layerMaterial = true;
            }
            const material = mesh.material as Material;
            if (!layerMaterials[layer].includes(material)) layerMaterials[layer].push(material);
          }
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
          if (n)
            walls.push({
              object,
              inner: object.userData.inner === -1 ? -1 : 1,
              normal: { x: n.x, z: n.z },
              opacity: 1,
              applied: -1,
            });
        }
        if (object.name.startsWith('record_') && isRoomItemKey(object.userData.key))
          items.set(object.userData.key, { object, top: new Vector3(), seat: new Vector3() });
      });
      measureItems();
      remapFloor();
    },

    /** Compiles the shaders of new designs in the background, so `dress` does not freeze. */
    async warm(scene: Scene, camera: Camera, pieces: RoomPieces, reducedMotion: boolean) {
      const gl = renderer;
      if (!gl) return;
      await Promise.all(
        Object.entries(pieces)
          .filter(([slot, piece]) => worn.get(slot as RoomSlot)?.piece !== piece)
          .map(([slot, piece]) =>
            gl.compileAsync(
              slot === 'world' ? worldOf(piece, reducedMotion).object : piece,
              camera,
              scene,
            ),
          ),
      );
    },

    /** Puts these designs on the room, and the room's own look back on every other part. */
    dress(room: Object3D, scene: Scene, pieces: RoomPieces, reducedMotion: boolean) {
      for (const [slot, { piece, takeOff }] of worn) {
        if (pieces[slot] === piece) continue;
        takeOff();
        worn.delete(slot);
      }
      for (const [name, piece] of Object.entries(pieces)) {
        const slot = name as RoomSlot;
        if (worn.has(slot)) continue;
        let takeOff: () => void;
        if (slot === 'world') {
          const built = worldOf(piece, reducedMotion);
          built.enter(scene);
          built.setDistance(distance);
          world = built;
          takeOff = () => {
            built.leave();
            world = null;
          };
        } else if (slot === 'pet') {
          // Beside the room, not in it: presses go through to the object behind.
          const next = createRoomPet(piece);
          scene.add(piece);
          pet = next;
          takeOff = () => {
            piece.removeFromParent();
            pet = null;
          };
        } else takeOff = slot === 'wall' ? coverWalls(piece) : placePiece(slot, piece, room);
        worn.set(slot, { piece, takeOff });
      }
      for (const [slot, meshes] of ownParts)
        for (const mesh of meshes) mesh.visible = !worn.has(slot as RoomSlot);
      measureItems();
      remapFloor();
      if (renderer) renderer.shadowMap.needsUpdate = true;
    },

    /** Moves the middle of the view aside, out from under a panel (null moves it back). */
    shiftView(goal: ViewShift | null) {
      shiftGoal = goal;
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
        .addScaledVector(direction.normalize(), (distance = roomCameraDistance(width / height)));
      camera.lookAt(TARGET);
      world?.setDistance(distance);
    },

    setCharacter(next: AvatarInstance | null) {
      character = next;
      headBone = null;
      seated = null;
      if (renderer) renderer.shadowMap.needsUpdate = true;
      for (const material of layerMaterials.character) material.dispose();
      layerMaterials.character = [];
      layerAmount.character = -1;
      if (!next) return;
      // The avatar material is shared with portraits elsewhere; the room fades its own copies.
      next.object.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh || Array.isArray(mesh.material)) return;
        const copy = (mesh.material as Material).clone();
        copy.userData.baseOpacity = copy.opacity;
        mesh.material = copy;
        layerMaterials.character.push(copy);
      });
      next.object.scale.setScalar(AVATAR_SCALE);
      next.object.position.copy(AVATAR_POSITION);
      next.object.rotation.y = Math.PI / 4;
      next.object.traverse((object) => {
        object.castShadow = true;
      });
      // Measured in the bind pose from the geometry itself: Box3 on a skinned mesh comes out
      // several times too tall here.
      next.object.updateWorldMatrix(true, true);
      headBone = next.object.getObjectByName('head') ?? null;
      const top = new Box3();
      next.object.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh || !mesh.visible) return;
        mesh.geometry.computeBoundingBox();
        top.union(mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
      });
      headTop = headBone ? top.max.y - headBone.getWorldPosition(head).y : 0;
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

      const ease = reducedMotion ? 1 : 1 - Math.exp(-Math.min(delta, 0.05) * 8);
      for (const layer of LAYERS) {
        const goal = layerGoal[layer];
        const current = layerAmount[layer];
        let next = current < 0 ? goal : current + (goal - current) * ease;
        if (Math.abs(next - goal) < 0.002) next = goal;
        if (next === current) continue;
        layerAmount[layer] = next;
        changed = true;
        if (layer === 'walls')
          for (const material of layerMaterials.floor) fadeMaterial(material, next);
        else for (const material of layerMaterials[layer]) fadeMaterial(material, next);
      }

      const [goalX, goalY] = shiftGoal?.(width, height) ?? [0, 0];
      const size = `${width}x${height}`;
      if (shift.x !== goalX || shift.y !== goalY || (shift.size !== size && shift.size)) {
        shift.x = Math.abs(goalX - shift.x) < 0.5 ? goalX : shift.x + (goalX - shift.x) * ease;
        shift.y = Math.abs(goalY - shift.y) < 0.5 ? goalY : shift.y + (goalY - shift.y) * ease;
        shift.size = size;
        (camera as PerspectiveCamera).setViewOffset(width, height, shift.x, shift.y, width, height);
      }
      world?.frame(Math.min(delta, 0.05));

      if (showcaseMoving && controls) {
        // Glide to the character's front (or back to the room) around the orbit target.
        const perspective = camera as PerspectiveCamera;
        if (closeUp && character) aim.copy(character.object.position).setY(CLOSE_UP_HEIGHT);
        else aim.copy(TARGET);
        offset.copy(camera.position).sub(controls.target);
        controls.target.lerp(aim, ease);
        // In: to the character's front. Out: back to the angle the room opens at.
        const azimuth = Math.atan2(offset.x, offset.z);
        const goal = closeUp && character ? character.object.rotation.y : HOME_AZIMUTH;
        const turn = Math.atan2(Math.sin(goal - azimuth), Math.cos(goal - azimuth));
        offset.applyAxisAngle(UP, turn * ease);
        camera.position.copy(controls.target).add(offset);
        camera.lookAt(controls.target);
        const zoom = closeUp ? CLOSE_UP_ZOOM : 1;
        perspective.zoom += (zoom - perspective.zoom) * ease;
        if (
          controls.target.distanceTo(aim) < 0.005 &&
          Math.abs(zoom - perspective.zoom) < 0.005 &&
          Math.abs(turn * (1 - ease)) < 0.002
        ) {
          controls.target.copy(aim);
          perspective.zoom = zoom;
          showcaseMoving = false;
        }
        perspective.updateProjectionMatrix();
        changed = true;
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
        const shown = wall.opacity * layerAmount.walls;
        if (Math.abs(shown - wall.applied) < 0.001) continue;
        wall.applied = shown;
        changed = true;
        wall.object.visible = wall.opacity > 0.02;
        wall.object.traverse((child) => {
          const mesh = child as Mesh;
          if (mesh.isMesh) fadeMaterial(mesh.material as Material, shown);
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
          !browsing &&
          seated?.key !== key &&
          (focused === null || focused === key);
        label.style.transform = `translate(${((screen.x + 1) / 2) * width}px, ${((1 - screen.y) / 2) * height}px) translate(-50%, -100%)`;
        label.style.opacity = visible ? '1' : '0';
      }
      if (characterLabel) {
        const visible = Boolean(headBone) && !browsing && focused === null && !seated;
        if (headBone) {
          headBone.getWorldPosition(head);
          // A little above the hair, so the tag does not sit on the head.
          head.y += headTop + TAG_GAP;
          screen.copy(head).project(camera);
          characterLabel.style.transform = `translate(${((screen.x + 1) / 2) * width}px, ${((1 - screen.y) / 2) * height}px) translate(-50%, -100%)`;
        }
        characterLabel.style.opacity = visible ? '1' : '0';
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
      if (
        pet?.frame(
          character?.object ?? null,
          headBone,
          Math.atan2(view.x, view.z),
          petFloor,
          Math.min(delta, 0.05),
          reducedMotion,
        )
      )
        changed = true;
      if (renderer && (changed || (character && frameCount % SHADOW_EVERY_FRAMES === 0)))
        renderer.shadowMap.needsUpdate = true;
      character?.update(Math.min(delta, 0.05));
    },
  };
}

export type RoomRuntime = ReturnType<typeof createRoomRuntime>;
