import { CatmullRomCurve3, Vector3 } from 'three';

/**
 * The plan of the village: a clearing in a mountain forest with a creek across it.
 * North is -z; the camera always looks north, so doors face south.
 */

export interface Point {
  x: number;
  z: number;
}

export type HouseKind = 'a' | 'b' | 'c' | 'd' | 'e' | 'f';

/** Width and depth of each house model, front facing +z, and how far aside its door is. */
const HOUSES: Record<HouseKind, { width: number; depth: number; door: number }> = {
  a: { width: 5.3, depth: 4.2, door: 0 },
  b: { width: 5.6, depth: 4.4, door: -1.3 },
  c: { width: 5.3, depth: 3.8, door: 0 },
  d: { width: 5.3, depth: 4.2, door: 0.2 },
  e: { width: 5.6, depth: 5.6, door: 0 },
  f: { width: 5.6, depth: 3.8, door: 0.6 },
};
const HOUSE_KINDS = Object.keys(HOUSES) as HouseKind[];

export const ROOF_COLORS = [
  '#e98b7e',
  '#6fa8d8',
  '#f0b45f',
  '#7cc4a4',
  '#a893dd',
  '#e58fae',
] as const;

/** Scattered over the clearing and filled in this order; `turn` keeps them from standing in line. */
const LOTS: readonly (Point & { turn: number })[] = [
  { x: -11, z: -18, turn: 0.16 },
  { x: 23, z: -1, turn: -0.2 },
  { x: -23, z: 1, turn: 0.22 },
  { x: 12, z: -19, turn: -0.12 },
  { x: 11, z: 18, turn: 0.1 },
  { x: -12, z: 17, turn: -0.08 },
];
export const LOT_COUNT = LOTS.length;

/** The campfire in the middle and the trodden earth around it. */
export const FIRE = { x: 0, z: 0, radius: 1 };
export const SQUARE_RADIUS = 3.7;
/** Where the user stands on arriving. */
export const ARRIVAL: Point = { x: 0, z: 6 };

/** The creek runs from west to east behind the campfire; this is its middle at an x. */
export const creekAt = (x: number) => -8.6 + 1.3 * Math.sin(x * 0.14 + 0.6);
export const CREEK_HALF = 1.45;
export const BRIDGE = { x: 1, half: 1.25 };

/** Distance from the campfire to the forest in a direction; nobody walks further. */
export function edgeAt(angle: number) {
  const round =
    31 +
    1.7 * Math.sin(2 * angle + 0.6) +
    1.3 * Math.sin(3 * angle + 2) +
    0.8 * Math.sin(5 * angle);
  // Wider than deep, like the screen.
  return round * (1 + 0.1 * Math.sin(angle) ** 2);
}

const angleOf = (point: Point) => Math.atan2(point.x, point.z);

export interface House {
  kind: HouseKind;
  roof: string;
  center: Point;
  /** Turn around y; the front faces +z at 0. */
  rotation: number;
  width: number;
  depth: number;
  /** The spot in front of the door. */
  door: Point;
  /** Where the person who lives there stands. */
  host: Point;
}

/** A small stable number for a name, so a person's house looks the same every time. */
export function hashOf(text: string) {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0)!, 16777619);
  return hash >>> 0;
}

/** Point `ahead` in front of a house's middle and `side` to its right. */
export function besideHouse(
  house: Pick<House, 'center' | 'rotation'>,
  side: number,
  ahead: number,
): Point {
  const sin = Math.sin(house.rotation);
  const cos = Math.cos(house.rotation);
  return {
    x: house.center.x + sin * ahead + cos * side,
    z: house.center.z + cos * ahead - sin * side,
  };
}

/** One house per name, on the lots in order; no two share a shape or roof colour. */
export function layHouses(names: readonly string[]): House[] {
  const roofs = new Set<string>();
  const kinds = new Set<HouseKind>();
  const pick = <T>(all: readonly T[], used: Set<T>, start: number) => {
    const found = all.map((_, i) => all[(start + i) % all.length]).find((item) => !used.has(item));
    used.add(found ?? all[0]);
    return found ?? all[0];
  };
  return names.slice(0, LOT_COUNT).map((name, i) => {
    const { x, z, turn } = LOTS[i];
    const hash = hashOf(name);
    const kind = pick(HOUSE_KINDS, kinds, hash % HOUSE_KINDS.length);
    const { width, depth, door } = HOUSES[kind];
    const base = { center: { x, z }, rotation: turn };
    return {
      ...base,
      kind,
      roof: pick<string>(ROOF_COLORS, roofs, (hash >>> 8) % ROOF_COLORS.length),
      width,
      depth,
      door: besideHouse(base, door, depth / 2 + 1.5),
      host: besideHouse(base, door + 1.6, depth / 2 + 0.9),
    };
  });
}

/** The point in a house's own axes: x along its front, z out of the door. */
function insideHouse(house: House, point: Point): Point {
  const dx = point.x - house.center.x;
  const dz = point.z - house.center.z;
  const sin = Math.sin(house.rotation);
  const cos = Math.cos(house.rotation);
  return { x: dx * cos - dz * sin, z: dx * sin + dz * cos };
}

export interface Circle extends Point {
  radius: number;
}

function outOfCircle(point: Point, circle: Circle, body: number): Point {
  const dx = point.x - circle.x;
  const dz = point.z - circle.z;
  const radius = circle.radius + body;
  const distance = Math.hypot(dx, dz);
  if (distance >= radius) return point;
  if (distance < 1e-6) return { x: circle.x, z: circle.z + radius };
  return { x: circle.x + (dx / distance) * radius, z: circle.z + (dz / distance) * radius };
}

/** Back to the bank, or back onto the bridge, whichever is closer. */
function outOfCreek(point: Point, body: number): Point {
  const middle = creekAt(point.x);
  const deep = CREEK_HALF + body - Math.abs(point.z - middle);
  if (deep <= 0) return point;
  const aside = point.x - BRIDGE.x;
  const off = Math.abs(aside) - (BRIDGE.half - body);
  if (off <= 0) return point;
  if (off < deep) return { x: point.x - Math.sign(aside) * off, z: point.z };
  return { x: point.x, z: point.z + (point.z < middle ? -deep : deep) };
}

/** Moves a point out of the water, houses, people and trees, and back into the clearing. */
export function keepOut(
  point: Point,
  houses: readonly House[],
  trees: readonly Circle[] = [],
  body = 0.35,
): Point {
  let at = outOfCreek(outOfCircle(point, FIRE, body), body);
  for (const tree of trees) at = outOfCircle(at, tree, body);
  for (const house of houses) {
    const local = insideHouse(house, at);
    const overX = house.width / 2 + body - Math.abs(local.x);
    const overZ = house.depth / 2 + body - Math.abs(local.z);
    if (overX > 0 && overZ > 0) {
      if (overX < overZ) local.x += Math.sign(local.x || 1) * overX;
      else local.z += Math.sign(local.z || 1) * overZ;
      at = besideHouse(house, local.x, local.z);
    }
    at = outOfCircle(at, { ...house.host, radius: 0.35 }, body);
  }
  const distance = Math.hypot(at.x, at.z);
  const limit = edgeAt(angleOf(at));
  return distance > limit ? { x: (at.x / distance) * limit, z: (at.z / distance) * limit } : at;
}

const isNorth = (point: Point) => point.z < creekAt(point.x);

/** Turning points to a spot: over the bridge if need be, and around the houses. */
export function routeTo(from: Point, to: Point, houses: readonly House[]): Point[] {
  if (isNorth(from) === isNorth(to)) return walkAround(from, to, houses);
  const bank = (north: boolean): Point => ({
    x: BRIDGE.x,
    z: creekAt(BRIDGE.x) + (north ? -1 : 1) * (CREEK_HALF + 0.9),
  });
  return [
    ...walkAround(from, bank(isNorth(from)), houses),
    bank(isNorth(to)),
    ...walkAround(bank(isNorth(to)), to, houses),
  ];
}

/** Turning points on one side of the creek, beside whatever large thing stands in the way. */
function walkAround(from: Point, to: Point, houses: readonly House[], depth = 0): Point[] {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dz);
  if (length < 1e-3) return [];
  const blocks: Circle[] = [
    FIRE,
    ...houses.map((house) => ({
      ...house.center,
      radius: Math.hypot(house.width, house.depth) / 2 - 0.2,
    })),
  ];
  let first: { block: Circle; along: number; aside: number } | null = null;
  for (const block of blocks) {
    const bx = block.x - from.x;
    const bz = block.z - from.z;
    const along = (bx * dx + bz * dz) / length;
    // Positive when the block's middle lies to the left of the way.
    const aside = (bx * dz - bz * dx) / length;
    if (along <= 0 || along >= length || Math.abs(aside) >= block.radius + 0.2) continue;
    if (Math.hypot(block.x - to.x, block.z - to.z) < block.radius) continue;
    if (!first || along < first.along) first = { block, along, aside };
  }
  if (!first || depth > 3) return [to];
  const side = first.aside > 0 ? -1 : 1;
  const reach = first.block.radius + 0.9;
  const turn = {
    x: first.block.x + ((side * dz) / length) * reach,
    z: first.block.z - ((side * dx) / length) * reach,
  };
  return [...walkAround(from, turn, houses, depth + 1), ...walkAround(turn, to, houses, depth + 1)];
}

/** The house whose door the point is at, or -1. */
export function doorAt(point: Point, houses: readonly House[], reach = 2.2) {
  let best = -1;
  let closest = reach;
  houses.forEach((house, i) => {
    const distance = Math.hypot(house.door.x - point.x, house.door.z - point.z);
    if (distance < closest) [best, closest] = [i, distance];
  });
  return best;
}

/** Points along the trodden path from the campfire to a door. */
export function trailTo(house: House, houses: readonly House[]): Point[] {
  const start = { x: 0, z: isNorth(house.door) ? -2 : 1.4 };
  const turns = [start, ...routeTo(start, house.door, houses)];
  const curve = new CatmullRomCurve3(turns.map(({ x, z }) => new Vector3(x, 0, z)));
  return curve
    .getSpacedPoints(Math.ceil(curve.getLength() / 0.8))
    .map(({ x, z }) => ({ x, z }))
    .filter(({ x, z }) => Math.hypot(x, z) > SQUARE_RADIUS - 0.6);
}

/** Repeatable random numbers from 0 to 1, so the village looks the same on every visit. */
export function createRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Spot extends Point {
  turn: number;
  size: number;
}
export type TreeKind = 'tree-a' | 'tree-b' | 'tree-c' | 'tree-d';
export type Trees = Record<TreeKind, Spot[]>;

const TREE_KINDS = ['tree-a', 'tree-b', 'tree-c', 'tree-d'] as const;
const noTrees = (): Trees => ({ 'tree-a': [], 'tree-b': [], 'tree-c': [], 'tree-d': [] });

/** Trees in small groups inside the clearing, off the creek, the paths and every yard. */
export function plantTrees(): Trees {
  const random = createRandom(1228);
  const trees = noTrees();
  // Yards and paths as if every lot were taken, whoever moves in.
  const all = layHouses(LOTS.map((_, i) => String(i)));
  const taken: Circle[] = [
    { x: 0, z: 0, radius: SQUARE_RADIUS + 2 },
    { ...ARRIVAL, radius: 4 },
    { x: 0, z: 13, radius: 4 },
    ...all.flatMap((house) => trailTo(house, all).map((point) => ({ ...point, radius: 1 }))),
    ...LOTS.flatMap(({ x, z }) => [
      { x, z, radius: 4.8 },
      { x, z: z + 5, radius: 3.4 },
      { x, z: z + 9, radius: 2.6 },
    ]),
  ];
  const free = (point: Point) =>
    Math.abs(point.z - creekAt(point.x)) > CREEK_HALF + 1.3 &&
    taken.every(
      (circle) => Math.hypot(circle.x - point.x, circle.z - point.z) > circle.radius + 1.1,
    );
  for (let group = 0; group < 70; group++) {
    const angle = random() * Math.PI * 2;
    const away = Math.sqrt(random()) * (edgeAt(angle) - 1);
    const kind = TREE_KINDS[Math.floor(random() * TREE_KINDS.length)];
    for (let i = 0; i < 2; i++) {
      const point = {
        x: Math.sin(angle) * away + (random() - 0.5) * 5,
        z: Math.cos(angle) * away + (random() - 0.5) * 5,
      };
      if (Math.hypot(point.x, point.z) > edgeAt(angleOf(point)) - 0.5 || !free(point)) continue;
      trees[kind].push({ ...point, turn: random() * 6.28, size: 0.85 + random() * 0.4 });
      taken.push({ ...point, radius: 1.1 });
    }
  }
  return trees;
}

/** The deep forest around the clearing, mostly pines; nobody gets in. */
export function growForest(): Trees {
  const random = createRandom(77);
  const trees = noTrees();
  for (let row = 0; row < 6; row++) {
    const count = 74 + row * 9;
    for (let i = 0; i < count; i++) {
      const angle = ((i + (row % 2) / 2 + (random() - 0.5) * 0.5) / count) * Math.PI * 2;
      // The camera stands south of the user, so the forest starts further away there.
      const gap = 1.3 + 7 * Math.max(0, Math.cos(angle)) ** 0.5;
      const away = edgeAt(angle) + gap + row * 2.7 + random() * 0.9;
      const point = { x: Math.sin(angle) * away, z: Math.cos(angle) * away };
      if (Math.abs(point.z - creekAt(point.x)) < CREEK_HALF + 1) continue;
      const kind = random() < 0.7 ? 'tree-d' : TREE_KINDS[Math.floor(random() * 3)];
      trees[kind].push({
        ...point,
        turn: random() * 6.28,
        size: 0.9 + row * 0.04 + random() * 0.35,
      });
    }
  }
  return trees;
}

/** Trunks nobody can walk through. */
export const trunksOf = (trees: Trees): Circle[] =>
  Object.values(trees).flatMap((spots) => spots.map(({ x, z }) => ({ x, z, radius: 0.3 })));
