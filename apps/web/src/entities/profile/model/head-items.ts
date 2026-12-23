import {
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  Raycaster,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';

import type { Avatar } from './avatar-options';
import { angles, loft, paint, palette, rim, type Vec3 } from './head-shapes';
import { createSantaHat } from './santa-hat';

export type HeadItemId = Exclude<Avatar['head'], 'none'>;

/** Head bone origin in every character model. */
const HEAD_BONE = [0, 0.343, -0.002] as const;
/** Height of the ears, where the headset's band starts. */
const EAR_Y = 0.48;
/** Band height the headset is built with, before it is fitted to the hair. */
const BAND_RISE = 0.2;

const GREEN = palette(2, 4);
const YELLOW = palette(2, 5);
const RED = palette(2, 7);
const BROWN = palette(2, 1);
const WHITE = palette(3, 7);
const DARK = palette(3, 3);
const PURPLE = palette(1, 2);
const PINK = palette(1, 3);

/** Props that stand on top of the hair; they are built with their base at y = 0. */
const ON_TOP: ReadonlySet<HeadItemId> = new Set([
  'sprout',
  'fried-egg',
  'mini-crown',
  'coffee-cup',
]);

function sprout() {
  const leaf = (side: number) =>
    paint(new SphereGeometry(1, 12, 8), GREEN)
      .scale(0.058, 0.013, 0.04)
      .translate(0.054, 0, 0)
      .rotateZ(0.35)
      .rotateY(side > 0 ? 0.25 : Math.PI - 0.25)
      .translate(0, 0.055, 0);
  return [
    paint(new CylinderGeometry(0.008, 0.011, 0.075, 8), GREEN).translate(0, 0.025, 0),
    leaf(1),
    leaf(-1),
  ];
}

function friedEgg() {
  // Runny edge: the radius wobbles around the white.
  const ring = (size: number, y: number) =>
    angles.map((angle): Vec3 => {
      const radius = size * (1 + 0.1 * Math.sin(angle * 3 + 0.6) + 0.06 * Math.sin(angle * 5));
      return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
    });
  return [
    loft(
      [ring(0.14, 0), ring(0.152, 0.008), ring(0.14, 0.018), ring(0.08, 0.024), ring(0, 0.025)],
      WHITE,
    ),
    paint(new SphereGeometry(0.06, 16, 10), YELLOW)
      .scale(1, 0.75, 1)
      .translate(0.012, 0.024, 0.01),
  ];
}

function miniCrown() {
  const points = 5;
  const wall = (radius: number, top: boolean) =>
    angles.map((angle, i): Vec3 => {
      // Four sides per point: up to the tip and back down.
      const rise = 1 - Math.abs((i % 4) - 2) / 2;
      return [Math.cos(angle) * radius, top ? 0.036 + rise * 0.04 : 0, Math.sin(angle) * radius];
    });
  const jewels = Array.from({ length: points }, (_, k) => {
    const angle = angles[k * 4 + 2];
    return paint(new SphereGeometry(0.011, 8, 6), RED).translate(
      Math.cos(angle) * 0.086,
      0.08,
      Math.sin(angle) * 0.086,
    );
  });
  return [
    loft(
      [
        wall(0.07, false),
        wall(0.08, false),
        wall(0.088, true),
        wall(0.078, true),
        wall(0.07, false),
      ],
      YELLOW,
    ),
    ...jewels,
  ];
}

function coffeeCup() {
  const part = (top: number, bottom: number, height: number, y: number, uv: typeof WHITE) =>
    paint(new CylinderGeometry(top, bottom, height, 20), uv).translate(0, y + height / 2, 0);
  return [
    part(0.055, 0.044, 0.07, 0, WHITE),
    part(0.0545, 0.0495, 0.03, 0.02, BROWN),
    part(0.059, 0.059, 0.009, 0.068, DARK),
    part(0.048, 0.053, 0.009, 0.077, DARK),
  ];
}

/** An eye mask pushed up onto the forehead, so the character's eyes stay visible. */
function sleepMask() {
  const strap = loft(
    [-1, 1, 1, -1, -1].map((side, k) => {
      const radius = k === 1 || k === 2 ? (k === 1 ? 0.212 : 0.204) : k === 3 ? 0.204 : 0.212;
      return angles.map((angle): Vec3 => {
        const [x, z] = rim(angle, radius, 0.7);
        return [x, 0.572 + side * 0.011, z];
      });
    }),
    DARK,
  );
  const lobe = (x: number) =>
    paint(new SphereGeometry(1, 16, 10), PURPLE)
      .scale(0.086, 0.045, 0.02)
      .translate(x, 0.57, 0.216);
  const lashes = (x: number) =>
    paint(new TorusGeometry(0.03, 0.0045, 6, 12, Math.PI * 0.7), WHITE)
      .rotateZ(Math.PI * 1.15)
      .translate(x, 0.585, 0.236);
  return [strap, lobe(-0.07), lobe(0.07), lashes(-0.07), lashes(0.07)];
}

function headsetBand() {
  const arc = Array.from({ length: 17 }, (_, k) => {
    const angle = (k / 16) * Math.PI;
    // Squared off, so the band clears the corners of the blocky head.
    const [x, y] = rim(angle, 1, 0.8);
    return new Vector3(x * 0.24, y * BAND_RISE, 0);
  });
  return paint(new TubeGeometry(new CatmullRomCurve3(arc), 32, 0.016, 8), DARK);
}

function headsetPads() {
  return [-1, 1].flatMap((side) => {
    const disc = (radius: number, width: number, x: number, uv: typeof WHITE) =>
      paint(new CylinderGeometry(radius, radius, width, 20), uv)
        .rotateZ(Math.PI / 2)
        .translate(side * x, EAR_Y, 0);
    return [
      disc(0.066, 0.045, 0.232, DARK),
      disc(0.05, 0.012, 0.258, PURPLE),
      disc(0.024, 0.01, 0.266, PINK),
    ];
  });
}

/** Builds every head prop once; characters wear clones that share the geometry. */
export function createHeadItems(material: Material): Record<HeadItemId, Object3D> {
  const build = (geometries: BufferGeometry[]) => {
    const group = new Group();
    // No shadows: on the ground they would show as loose specks beside the character.
    for (const geometry of geometries) group.add(new Mesh(geometry, material));
    return group;
  };
  const band = build([headsetBand()]);
  band.name = 'headset-band';
  band.position.y = EAR_Y;
  const headset = build(headsetPads());
  headset.add(band);
  return {
    'santa-hat': createSantaHat(material),
    sprout: build(sprout()),
    'fried-egg': build(friedEgg()),
    'mini-crown': build(miniCrown()),
    'sleep-mask': build(sleepMask()),
    headset,
    'coffee-cup': build(coffeeCup()),
  };
}

/** Height of the head or hair near the crown, which differs between hair styles. */
function crownHeight(head: BufferGeometry, material: Material) {
  const mesh = new Mesh(head, material);
  const ray = new Raycaster();
  const down = new Vector3(0, -1, 0);
  const heights = [-0.06, 0, 0.06].flatMap((x) =>
    [-0.05, 0, 0.05].map((z) => {
      ray.set(new Vector3(x, 1, z), down);
      return ray.intersectObject(mesh)[0]?.point.y ?? 0;
    }),
  );
  return Math.max(...heights);
}

/** A copy of the prop fitted to this head, ready to hang from the head bone. */
export function fitHeadItem(
  id: HeadItemId,
  item: Object3D,
  head: BufferGeometry,
  material: Material,
): Object3D {
  const worn = item.clone();
  worn.position.set(-HEAD_BONE[0], -HEAD_BONE[1], -HEAD_BONE[2]);
  if (ON_TOP.has(id)) worn.position.y += crownHeight(head, material);
  const band = worn.getObjectByName('headset-band');
  // The band rests on the hair, whatever its height.
  if (band) band.scale.y = (crownHeight(head, material) + 0.012 - EAR_Y) / BAND_RISE;
  return worn;
}
