import {
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  type Material,
} from 'three';

/*
 * The hat is built in code in the head mesh's own coordinates (every character shares one skull,
 * x ±0.17 and y up to 0.66), then moved so it can hang from the head bone.
 */

/** Head bone origin in every character model. */
const HEAD_BONE = [0, 0.343, -0.002] as const;
/** Hair and skull above this height are tucked under the hat. */
const TUCK_Y = 0.6;
/** Half-size a tucked point may reach, safely inside the brim. */
const TUCK_RADIUS = 0.165;
/** Hair behind the brim itself is pulled in to this half-size, so no tips stick out. */
const BRIM_Y = 0.545;
const BRIM_RADIUS = 0.2;

const SIDES = 20;
/** Centres of `colormap.png` cells (row 2, column 7) and (row 3, column 7). */
const RED = [7.5 / 8, 2.5 / 4] as const;
const WHITE = [7.5 / 8, 3.5 / 4] as const;

type Vec3 = [number, number, number];
interface Ring {
  center: Vec3;
  radius: number;
  /** Lean of the ring towards the character's side, in radians. */
  tilt: number;
}

/** Moves a head point that would poke through the hat to where the hat hides it. */
export function tuckUnderHat([x, y, z]: Vec3): Vec3 {
  if (y <= BRIM_Y) return [x, y, z];
  const radius = y > TUCK_Y ? TUCK_RADIUS : BRIM_RADIUS;
  const scale = Math.min(1, radius / Math.max(Math.abs(x), Math.abs(z), 1e-6));
  return [x * scale, Math.min(y, TUCK_Y), z * scale];
}

/** A point on a rounded square, which follows the blocky skull better than a circle. */
function rim(angle: number, radius: number, square: number): [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const power = 2 / (2 + square * 2);
  return [
    Math.sign(c) * Math.abs(c) ** power * radius,
    Math.sign(s) * Math.abs(s) ** power * radius,
  ];
}

/** Skins consecutive rings of points into one smooth surface of a single palette colour. */
function loft(rings: Vec3[][], uv: readonly [number, number]) {
  const geometry = new BufferGeometry();
  const index: number[] = [];
  const size = rings[0].length;
  for (let r = 0; r < rings.length - 1; r++)
    for (let i = 0; i < size; i++) {
      const a = r * size + i;
      const b = r * size + ((i + 1) % size);
      index.push(a, a + size, b, b, a + size, b + size);
    }
  geometry.setAttribute('position', new Float32BufferAttribute(rings.flat(2), 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return paint(geometry, uv);
}

function paint(geometry: BufferGeometry, uv: readonly [number, number]) {
  const count = geometry.attributes.position.count;
  geometry.setAttribute(
    'uv',
    new Float32BufferAttribute(
      Array.from({ length: count }, () => uv).flatMap((cell) => [...cell]),
      2,
    ),
  );
  return geometry;
}

const angles = Array.from({ length: SIDES }, (_, i) => (i / SIDES) * Math.PI * 2);

/** The red cone: upright over the skull, then folding over to the character's side. */
function cone() {
  const rings: Ring[] = [
    { center: [0, 0.58, 0], radius: 0.19, tilt: 0 },
    { center: [0, 0.65, 0], radius: 0.184, tilt: 0 },
    { center: [0.012, 0.692, -0.004], radius: 0.15, tilt: -0.2 },
    { center: [0.05, 0.718, -0.008], radius: 0.105, tilt: -0.55 },
    { center: [0.11, 0.728, -0.01], radius: 0.07, tilt: -1.15 },
    { center: [0.165, 0.71, -0.01], radius: 0.05, tilt: -1.8 },
    { center: [0.205, 0.672, -0.01], radius: 0.032, tilt: -2.3 },
    { center: [0.222, 0.645, -0.01], radius: 0.014, tilt: -2.5 },
  ];
  return loft(
    rings.map(({ center, radius, tilt }, level) =>
      angles.map((angle): Vec3 => {
        const [x, z] = rim(angle, radius, level < 2 ? 0.7 : 0.25);
        return [center[0] + x * Math.cos(tilt), center[1] + x * Math.sin(tilt), center[2] + z];
      }),
    ),
    RED,
  );
}

/** The white fur band: a fat ring around the forehead, clear of the eyes. */
function brim() {
  const steps = 10;
  return loft(
    Array.from({ length: steps + 1 }, (_, k) => {
      const turn = (k / steps) * Math.PI * 2;
      return angles.map((angle): Vec3 => {
        const [x, z] = rim(angle, 0.192 + Math.cos(turn) * 0.03, 0.7);
        return [x, 0.588 + Math.sin(turn) * 0.036, z];
      });
    }),
    WHITE,
  );
}

/** Builds the hat once; characters wear clones that share its geometry. */
export function createSantaHat(material: Material): Group {
  const pompom = paint(new IcosahedronGeometry(0.05, 2), WHITE).translate(0.238, 0.632, -0.01);
  const hat = new Group();
  for (const geometry of [cone(), brim(), pompom]) {
    geometry.translate(-HEAD_BONE[0], -HEAD_BONE[1], -HEAD_BONE[2]);
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = true;
    hat.add(mesh);
  }
  return hat;
}
