import { Group, IcosahedronGeometry, Mesh, type Material } from 'three';

import { angles, loft, paint, palette, rim, type Vec3 } from './head-shapes';

/*
 * The hat is built in code in the head mesh's own coordinates (every character shares one skull,
 * x ±0.17 and y up to 0.66).
 */

const RED = palette(2, 7);
const WHITE = palette(3, 7);

/** Hair and skull above this height are tucked under the hat. */
const TUCK_Y = 0.6;
/** Half-size a tucked point may reach, safely inside the brim. */
const TUCK_RADIUS = 0.165;
/** Hair behind the brim itself is pulled in to this half-size, so no tips stick out. */
const BRIM_Y = 0.545;
const BRIM_RADIUS = 0.2;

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

export function createSantaHat(material: Material): Group {
  const pompom = paint(new IcosahedronGeometry(0.05, 2), WHITE).translate(0.238, 0.632, -0.01);
  const hat = new Group();
  for (const geometry of [cone(), brim(), pompom]) {
    hat.add(new Mesh(geometry, material));
  }
  return hat;
}
