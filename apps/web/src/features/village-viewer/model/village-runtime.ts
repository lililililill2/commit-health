import { Vector3, type PerspectiveCamera } from 'three';

import type { AvatarInstance } from '@/entities/profile';

import {
  ARRIVAL,
  doorAt,
  keepOut,
  plantTrees,
  routeTo,
  trunksOf,
  type House,
  type Point,
} from './village-layout';
import type { VillageScene } from './village-scene';

const AVATAR_SCALE = 1.95;
const WALK_SPEED = 3.5;
const RUN_SPEED = 6.8;
/** A clicked spot further than this is run to. */
const RUN_FROM = 7;
/** The camera always looks north from above; it comes closer while a neighbour is greeted. */
const DISTANCE = 17;
const TILT = 0.31;
/** How far north of the user the camera looks, so more of the way ahead is visible. */
const LOOK_AHEAD = 2.2;
const CLOSE_DISTANCE = 7.6;
const CLOSE_TILT = 0.3;
const ARRIVAL_MS = 1600;
/** How far the open panel pushes the view aside, in pixels. */
const PANEL_SHIFT = 180;
/** People further away than this stand still, and beyond the second they are not drawn. */
const LIVELY_WITHIN = 20;
const DRAWN_WITHIN = 42;
const LABEL_WITHIN = 30;
const LABEL_HEIGHT = 4.5;

const DIRECTIONS: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};
export const isWalkKey = (code: string) => code in DIRECTIONS;

const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const smooth = (t: number) => t * t * (3 - 2 * t);

interface Host {
  avatar: AvatarInstance;
  house: House;
  /** Seconds left of the greeting nod. */
  nod: number;
  turn: number;
}

/** Mutable state of the walk, kept outside React: the frame loop never re-renders. */
export function createVillageRuntime() {
  let scene: VillageScene | null = null;
  let houses: readonly House[] = [];
  let me: AvatarInstance | null = null;
  let hosts: Host[] = [];
  const trunks = trunksOf(plantTrees());
  const at = { ...ARRIVAL };
  let facing = 0;
  let tilt = TILT;
  let distance = DISTANCE;
  let shift = 0;
  let near = -1;
  let looking = -1;
  let seconds = 0;
  let arrivedMs = 0;
  let route: Point[] = [];
  let openOnArrival = -1;
  let stuck = 0;
  let running = false;
  const pressed = new Set<string>();
  const labels: (HTMLElement | null)[] = [];
  let marker: SVGElement | null = null;
  const target = new Vector3(at.x, 1, at.z);
  const screen = new Vector3();
  let slowFrames = 0;
  let countedFrames = 0;
  let onNear: (index: number) => void = () => undefined;
  let onArrive: (index: number) => void = () => undefined;

  const place = (avatar: AvatarInstance, index: number, point: Point, turn: number) => {
    avatar.object.position.set(point.x, 0.03, point.z);
    avatar.object.rotation.y = turn;
    scene?.shade(index, point.x, point.z);
  };

  /** Keys win over a clicked route; both end up as one direction. */
  function heading(): Point | null {
    let x = 0;
    let z = 0;
    for (const code of pressed) {
      x += DIRECTIONS[code][0];
      z += DIRECTIONS[code][1];
    }
    if (x || z) {
      route = [];
      openOnArrival = -1;
      const length = Math.hypot(x, z);
      return { x: x / length, z: z / length };
    }
    while (route.length) {
      const dx = route[0].x - at.x;
      const dz = route[0].z - at.z;
      const length = Math.hypot(dx, dz);
      if (length > 0.2) return { x: dx / length, z: dz / length };
      route.shift();
    }
    if (openOnArrival >= 0) {
      const index = openOnArrival;
      openOnArrival = -1;
      onArrive(index);
    }
    return null;
  }

  const wayLeft = () => {
    let from: Point = at;
    let length = 0;
    for (const point of route) {
      length += Math.hypot(point.x - from.x, point.z - from.z);
      from = point;
    }
    return length;
  };

  function walk(delta: number) {
    const direction = heading();
    if (!me) return;
    const runs = running || (route.length > 0 && wayLeft() > RUN_FROM);
    if (direction) {
      const length = (runs ? RUN_SPEED : WALK_SPEED) * delta;
      const next = keepOut(
        { x: at.x + direction.x * length, z: at.z + direction.z * length },
        houses,
        trunks,
      );
      const moved = Math.hypot(next.x - at.x, next.z - at.z);
      // A clicked spot that cannot be reached: stop instead of running on the spot.
      stuck = route.length && moved < length * 0.25 ? stuck + delta : 0;
      if (stuck > 0.5) {
        route = [];
        openOnArrival = -1;
        stuck = 0;
      }
      Object.assign(at, next);
      const goal = Math.atan2(direction.x, direction.z);
      facing += wrap(goal - facing) * Math.min(1, delta * 12);
    } else if (looking >= 0) {
      const { host } = houses[looking];
      facing += wrap(Math.atan2(host.x - at.x, host.z - at.z) - facing) * Math.min(1, delta * 8);
    }
    me.play(direction ? (runs ? 'sprint' : 'walk') : 'idle');
    place(me, 0, at, facing);
    me.update(delta);
    marker?.setAttribute(
      'transform',
      `translate(${at.x.toFixed(2)} ${at.z.toFixed(2)}) rotate(${((-facing * 180) / Math.PI + 180).toFixed(0)})`,
    );

    const found = doorAt(at, houses);
    if (found !== near) {
      near = found;
      if (hosts[found]) hosts[found].nod = 1.5;
      onNear(found);
    }
  }

  function greet(delta: number) {
    hosts.forEach((host, i) => {
      const { house, avatar } = host;
      const dx = at.x - house.host.x;
      const dz = at.z - house.host.z;
      const away = Math.hypot(dx, dz);
      avatar.object.visible = away < DRAWN_WITHIN;
      if (away > LIVELY_WITHIN) return;
      // People turn to someone who comes close; while their panel is open they face the camera.
      const goal = i === looking || away >= 5 ? house.rotation : Math.atan2(dx, dz);
      host.turn += wrap(goal - host.turn) * Math.min(1, delta * 5);
      host.nod = Math.max(0, host.nod - delta);
      avatar.play(host.nod > 0 ? 'emote-yes' : 'idle');
      place(avatar, i + 1, house.host, host.turn);
      avatar.update(delta);
    });
  }

  function follow(camera: PerspectiveCamera, delta: number, width: number, height: number) {
    const ease = 1 - Math.exp(-delta * 4.5);
    const focus = looking >= 0 ? houses[looking] : null;
    tilt += ((focus ? CLOSE_TILT : TILT) - tilt) * ease;
    distance += ((focus ? CLOSE_DISTANCE : DISTANCE) - distance) * ease;
    shift += ((focus && width >= 900 ? PANEL_SHIFT : 0) - shift) * ease;
    // Looks between the user and the neighbour while they talk.
    const x = focus ? (at.x + focus.host.x) / 2 : at.x;
    const z = focus ? (at.z + focus.host.z) / 2 : at.z - LOOK_AHEAD;
    const catchUp = 1 - Math.exp(-delta * 9);
    target.x += (x - target.x) * catchUp;
    target.z += (z - target.z) * catchUp;

    const intro = 1 - smooth(Math.min(1, arrivedMs / ARRIVAL_MS));
    const angle = tilt + intro * 0.3;
    const reach = distance + intro * 14;
    camera.position.set(
      target.x,
      target.y + Math.sin(angle) * reach,
      target.z + Math.cos(angle) * reach,
    );
    camera.lookAt(target);
    if (shift > 0.5) camera.setViewOffset(width, height, shift, 0, width, height);
    else if (camera.view?.enabled) camera.clearViewOffset();
    camera.updateMatrixWorld();
  }

  function placeLabels(camera: PerspectiveCamera, width: number, height: number) {
    houses.forEach((house, i) => {
      const label = labels[i];
      if (!label) return;
      const { x, z } = house.center;
      screen.set(x, LABEL_HEIGHT, z).project(camera);
      const left = (screen.x * 0.5 + 0.5) * width;
      const top = (0.5 - screen.y * 0.5) * height;
      const shown =
        arrivedMs > ARRIVAL_MS * 0.6 &&
        screen.z < 1 &&
        top > 30 &&
        looking < 0 &&
        Math.hypot(x - at.x, z - at.z) < LABEL_WITHIN;
      label.style.opacity = shown ? '1' : '0';
      if (!shown) return;
      label.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -100%)`;
    });
  }

  return {
    setScene(next: VillageScene | null, laid: readonly House[]) {
      scene = next;
      houses = laid;
      near = -1;
    },
    setMe(avatar: AvatarInstance | null) {
      me = avatar;
      if (!avatar) return;
      avatar.object.scale.setScalar(AVATAR_SCALE);
      scene?.dress(avatar.object);
      place(avatar, 0, at, facing);
    },
    setHosts(avatars: readonly AvatarInstance[]) {
      hosts = avatars.map((avatar, i) => {
        const house = houses[i];
        avatar.object.scale.setScalar(AVATAR_SCALE);
        scene?.dress(avatar.object);
        place(avatar, i + 1, house.host, house.rotation);
        avatar.update(0);
        return { avatar, house, nod: 0, turn: house.rotation };
      });
    },
    setLabel(index: number, element: HTMLElement | null) {
      labels[index] = element;
    },
    /** The arrow on the map that shows where the user is. */
    setMarker(element: SVGElement | null) {
      marker = element;
    },
    listen(handlers: { near: (index: number) => void; arrive: (index: number) => void }) {
      onNear = handlers.near;
      onArrive = handlers.arrive;
    },
    /** Starts in front of a door, as when coming back out of that house. */
    startAt(index: number) {
      const house = houses[index];
      if (!house) return;
      Object.assign(at, house.door);
      target.set(at.x, 1, at.z);
      facing = house.rotation;
      arrivedMs = ARRIVAL_MS;
    },
    /** Skips the opening camera move. */
    skipArrival() {
      arrivedMs = ARRIVAL_MS;
    },
    press(code: string) {
      pressed.add(code);
    },
    release(code?: string) {
      if (code) pressed.delete(code);
      else pressed.clear();
    },
    run(on: boolean) {
      running = on;
    },
    walkTo(point: Point) {
      openOnArrival = -1;
      route = routeTo(at, keepOut(point, houses, trunks), houses);
    },
    /** Walks to a door and reports it on arrival. */
    visit(index: number) {
      route = routeTo(at, houses[index].door, houses);
      openOnArrival = index;
    },
    /** Brings the camera closer while a neighbour's panel is open; null goes back. */
    look(index: number | null) {
      looking = index ?? -1;
      if (index !== null) {
        pressed.clear();
        route = [];
      }
    },
    /** True once when the last second of frames was too slow to look smooth. */
    struggling(delta: number) {
      // A long pause is a hidden tab or loading, not a slow picture.
      if (delta > 0.25 || arrivedMs < ARRIVAL_MS) return false;
      countedFrames++;
      if (delta > 1 / 45) slowFrames++;
      if (countedFrames < 50) return false;
      const slow = slowFrames > 25;
      countedFrames = slowFrames = 0;
      return slow;
    },
    frame(camera: PerspectiveCamera, delta: number, width: number, height: number, still: boolean) {
      const step = Math.min(delta, 0.05);
      arrivedMs += step * 1000;
      walk(step);
      greet(step);
      follow(camera, step, width, height);
      scene?.reveal(camera, at.x, at.z);
      placeLabels(camera, width, height);
      if (still) return;
      seconds += step;
      scene?.animate(seconds);
    },
  };
}
export type VillageRuntime = ReturnType<typeof createVillageRuntime>;
