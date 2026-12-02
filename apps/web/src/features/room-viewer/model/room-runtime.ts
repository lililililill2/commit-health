import {
  Box3,
  Vector2,
  Vector3,
  type Camera,
  type PerspectiveCamera,
  type Material,
  type Mesh,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutlinePass } from 'three/examples/jsm/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';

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
}

const AVATAR_SCALE = 3.2;
const AVATAR_POSITION = new Vector3(0.6, 0, 1.6);
const TARGET = new Vector3(...ROOM_CAMERA.target);
/** Camera zoom while a record object is focused, and how fast the camera eases there. */
const FOCUS_ZOOM = 1.75;
const FOCUS_EASE = 0.1;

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
  const goalTarget = TARGET.clone();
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
    focus(key: RoomItemKey | null) {
      focused = key;
      const item = key ? items.get(key) : undefined;
      if (item) item.object.getWorldPosition(goalTarget).setY(0.9);
      else goalTarget.copy(TARGET);
    },

    attachRoom(scene: Object3D) {
      walls.length = 0;
      items.clear();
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
          if (n) walls.push({ object, normal: { x: n.x, z: n.z }, opacity: 1 });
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
      const composer = new EffectComposer(gl);
      composer.addPass(new RenderPass(scene, camera));
      const todo = new OutlinePass(new Vector2(width, height), scene, camera);
      Object.assign(todo, { edgeStrength: 2.2, edgeGlow: 0.8, edgeThickness: 1.6 });
      todo.visibleEdgeColor.set(0x7fd0df);
      todo.hiddenEdgeColor.set(0x000000);
      const hot = new OutlinePass(new Vector2(width, height), scene, camera);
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
      // Ease the orbit target and zoom; OrbitControls keeps the camera's angle around the target.
      const perspective = camera as PerspectiveCamera;
      const goalZoom = focused ? FOCUS_ZOOM : 1;
      if (controls) {
        if (reducedMotion) controls.target.copy(goalTarget);
        else controls.target.lerp(goalTarget, FOCUS_EASE);
      }
      if (Math.abs(perspective.zoom - goalZoom) > 0.001) {
        perspective.zoom = reducedMotion
          ? goalZoom
          : perspective.zoom + (goalZoom - perspective.zoom) * FOCUS_EASE;
        perspective.updateProjectionMatrix();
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
      character?.update(Math.min(delta, 0.05));
      if (!passes) return;
      passes.todo.selectedObjects = todo;
      passes.hot.selectedObjects = hot;
      passes.todo.edgeStrength = reducedMotion
        ? 2.4
        : 1.6 + 1.2 * (0.5 + 0.5 * Math.sin(elapsed * 1.8));
      passes.composer.render(delta);
    },
  };
}

export type RoomRuntime = ReturnType<typeof createRoomRuntime>;
