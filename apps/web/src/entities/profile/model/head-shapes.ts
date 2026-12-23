import { BufferGeometry, Float32BufferAttribute } from 'three';

/* Shapes shared by the head props that are built in code. */

export type Vec3 = [number, number, number];

/** Texture position of a flat colour: a cell (row, column) of the 4×8 `colormap.png`. */
export const palette = (row: number, column: number) =>
  [(column * 2 + 0.5) / 16, (row + 0.5) / 4] as const;

const SIDES = 20;
/** Directions around a ring. */
export const angles = Array.from({ length: SIDES }, (_, i) => (i / SIDES) * Math.PI * 2);

/** A point on a rounded square, which follows the blocky skull better than a circle. */
export function rim(angle: number, radius: number, square: number): [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const power = 2 / (2 + square * 2);
  return [
    Math.sign(c) * Math.abs(c) ** power * radius,
    Math.sign(s) * Math.abs(s) ** power * radius,
  ];
}

/** Skins consecutive rings of points into one smooth surface of a single palette colour. */
export function loft(rings: Vec3[][], uv: readonly [number, number]) {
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

/** Gives a whole shape one palette colour. */
export function paint(geometry: BufferGeometry, uv: readonly [number, number]) {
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
