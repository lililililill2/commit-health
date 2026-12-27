import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
  type Material,
  type Object3D,
  type PerspectiveCamera,
  type Texture,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import {
  BRIDGE,
  CREEK_HALF,
  LOT_COUNT,
  SQUARE_RADIUS,
  besideHouse,
  createRandom,
  creekAt,
  edgeAt,
  growForest,
  plantTrees,
  trailTo,
  type House,
  type Point,
  type Spot,
} from './village-layout';

/*
 * Built to stay cheap on the processor: everything that never moves is two meshes, its shadows
 * are drawn once, and materials are plain Lambert.
 */

let townPromise: Promise<Object3D> | undefined;

/** Houses, trees and flowers by name; loaded once per page. */
export function loadTown() {
  townPromise ??= new GLTFLoader().loadAsync('/models/village/town.glb').then(
    ({ scene }) => scene,
    (error: unknown) => {
      townPromise = undefined;
      throw error;
    },
  );
  return townPromise;
}

/**
 * Cuts a soft round hole into trees and houses between the camera and the user, so the user is
 * never lost behind them; whatever is right in front of the camera goes away altogether.
 */
function seeThrough(material: MeshLambertMaterial, user: { value: Vector3 }) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.userView = user;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 userView;\nvoid main() {')
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
        vec3 seen = -vViewPosition;
        float along = dot(seen, userView) / dot(userView, userView);
        float aside = length(seen - userView * along) / max(along, 0.001);
        float hidden = (1.0 - smoothstep(1.3, 1.9, aside)) * (1.0 - smoothstep(0.88, 0.94, along));
        hidden = max(hidden, 1.0 - smoothstep(5.0, 7.0, vViewPosition.z));
        float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (hidden > grain) discard;`,
      );
  };
  return material;
}

/** Collects many small coloured shapes into a single geometry. */
function createPile() {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const point = new Vector3();
  const normal = new Vector3();
  const tint = new Color();
  return {
    /** Adds a shape; `color` tints its own vertex colours, or paints it when it has none. */
    add(geometry: BufferGeometry, matrix: Matrix4, color?: Color) {
      const { position, normal: own, color: painted } = geometry.attributes;
      const start = positions.length / 3;
      for (let i = 0; i < position.count; i++) {
        point
          .fromBufferAttribute(position, i)
          .applyMatrix4(matrix)
          .toArray(positions, positions.length);
        normal
          .fromBufferAttribute(own, i)
          .transformDirection(matrix)
          .toArray(normals, normals.length);
        if (painted) tint.setRGB(painted.getX(i), painted.getY(i), painted.getZ(i));
        else tint.set(0xffffff);
        if (color) tint.multiply(color);
        tint.toArray(colors, colors.length);
      }
      const count = geometry.index ? geometry.index.count : position.count;
      for (let i = 0; i < count; i++) indices.push(start + (geometry.index?.getX(i) ?? i));
    },
    /** One upright-lit triangle, for the ground. */
    triangle(corners: readonly (readonly [number, number, number])[], shades: readonly Color[]) {
      const start = positions.length / 3;
      corners.forEach((corner, i) => {
        positions.push(...corner);
        normals.push(0, 1, 0);
        shades[i].toArray(colors, colors.length);
        indices.push(start + i);
      });
    },
    build() {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
      geometry.setAttribute(
        'normal',
        new BufferAttribute(
          Int8Array.from(normals, (n) => Math.round(n * 127)),
          3,
          true,
        ),
      );
      geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
      geometry.setIndex(new BufferAttribute(new Uint32Array(indices), 1));
      return geometry;
    },
  };
}
type Pile = ReturnType<typeof createPile>;

const UP = new Vector3(0, 1, 0);
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const color = (hex: string) => new Color(hex);

/** A wobbly patchwork of grass, darker under the forest. */
function layGround(pile: Pile, random: () => number) {
  const grass = ['#9cc76a', '#a3cd70', '#96c164'].map(color);
  const floor = ['#6f9f52', '#75a557', '#69984e'].map(color);
  const cell = 2.6;
  const reach = 25;
  const size = reach * 2 + 1;
  const corners = Array.from({ length: size * size }, (_, i) => {
    const x = ((i % size) - reach + (random() - 0.5) * 0.6) * cell;
    const z = (Math.floor(i / size) - reach + (random() - 0.5) * 0.6) * cell;
    return [x, 0, z] as const;
  });
  for (let row = 0; row < size - 1; row++)
    for (let column = 0; column < size - 1; column++) {
      const a = row * size + column;
      const halves =
        random() < 0.5
          ? [
              [a, a + size, a + 1],
              [a + 1, a + size, a + size + 1],
            ]
          : [
              [a, a + size, a + size + 1],
              [a, a + size + 1, a + 1],
            ];
      for (const half of halves) {
        const [x, , z] = corners[half[0]];
        const shades = Math.hypot(x, z) > edgeAt(Math.atan2(x, z)) ? floor : grass;
        const shade = shades[Math.floor(random() * 3)];
        pile.triangle(
          half.map((i) => corners[i]),
          [shade, shade, shade],
        );
      }
    }
}

/** A flat band along a line, such as a path or the creek. */
function layBand(
  pile: Pile,
  line: readonly Point[],
  halfWidth: (i: number) => number,
  y: number,
  shade: Color,
) {
  const sides = line.map(({ x, z }, i) => {
    const before = line[Math.max(0, i - 1)];
    const after = line[Math.min(line.length - 1, i + 1)];
    const length = Math.hypot(after.x - before.x, after.z - before.z) || 1;
    const [dx, dz] = [(after.x - before.x) / length, (after.z - before.z) / length];
    const half = halfWidth(i);
    return [[x + dz * half, y, z - dx * half] as const, [x - dz * half, y, z + dx * half] as const];
  });
  for (let i = 0; i + 1 < sides.length; i++) {
    const [left, right] = sides[i];
    const [nextLeft, nextRight] = sides[i + 1];
    pile.triangle([left, right, nextLeft], [shade, shade, shade]);
    pile.triangle([nextLeft, right, nextRight], [shade, shade, shade]);
  }
}

export interface VillageScene {
  root: Group;
  /** Puts a soft round shadow under each person. */
  shade: (index: number, x: number, z: number) => void;
  /** Gives a character the village's cheaper material. */
  dress: (character: Object3D) => void;
  /** Keeps the user visible behind trees and houses; call after the camera moved. */
  reveal: (camera: PerspectiveCamera, x: number, z: number) => void;
  /** Moves the campfire. */
  animate: (seconds: number) => void;
  dispose: () => void;
}

const FLAMES = 5;
const SPARKS = 9;

/** Builds the village around the campfire at the origin. */
export function buildVillage(town: Object3D, houses: readonly House[]): VillageScene {
  const root = new Group();
  const random = createRandom(20261228);
  const owned: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(item: T) => {
    owned.push(item);
    return item;
  };
  const ground = createPile();
  const things = createPile();
  const matrix = new Matrix4();
  const turned = new Quaternion();
  const at = new Vector3();
  const scale = new Vector3();

  const kit = (name: string) => {
    const meshes: Mesh[] = [];
    town.getObjectByName(name)?.traverse((object) => {
      if ((object as Mesh).isMesh) meshes.push(object as Mesh);
    });
    return meshes;
  };
  /** Stands copies of a kit model on the ground. */
  const plant = (name: string, spots: readonly Spot[], y = 0) => {
    for (const mesh of kit(name))
      for (const { x, z, turn, size } of spots)
        things.add(
          mesh.geometry,
          matrix.compose(at.set(x, y, z), turned.setFromAxisAngle(UP, turn), scale.setScalar(size)),
        );
  };
  /** Adds a simple shape and lets go of it. */
  const put = (
    pile: Pile,
    geometry: BufferGeometry,
    shade: Color,
    x: number,
    y: number,
    z: number,
    turn = 0,
  ) => {
    pile.add(
      geometry,
      matrix.compose(at.set(x, y, z), turned.setFromAxisAngle(UP, turn), scale.setScalar(1)),
      shade,
    );
    geometry.dispose();
  };
  const disc = (radius: number, shade: Color, x: number, y: number, z: number, wide = 1) => {
    const geometry = new CircleGeometry(radius, 28);
    ground.add(geometry, matrix.compose(at.set(x, y, z), FLAT, scale.set(wide, 1, 1)), shade);
    geometry.dispose();
  };

  layGround(ground, random);

  // Mountains close the view to the north; the camera never looks south.
  const slopes = ['#6d9a63', '#7ba56c', '#8fb0a0', '#a3bfc0'].map(color);
  const snow = color('#f6fafb');
  const raise = (x: number, z: number, wide: number, high: number, shade: Color, peak: boolean) => {
    const cone = new ConeGeometry(wide, high, 9, 4).toNonIndexed();
    const { position } = cone.attributes;
    for (let i = 0; i < position.count; i++) {
      // Corners at one place move together, so the slopes stay closed.
      const key = Math.round(position.getX(i) * 7 + position.getY(i) * 13 + position.getZ(i) * 29);
      const nudge = createRandom(key + Math.round(x * 100));
      position.setX(i, position.getX(i) * (0.82 + nudge() * 0.36));
      position.setZ(i, position.getZ(i) * (0.82 + nudge() * 0.36));
    }
    cone.computeVertexNormals();
    const shades = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i += 3) {
      const top = Math.max(position.getY(i), position.getY(i + 1), position.getY(i + 2));
      const face = peak && top > high * 0.3 ? snow : shade;
      for (let k = 0; k < 3; k++) face.toArray(shades, (i + k) * 3);
    }
    cone.setAttribute('color', new BufferAttribute(shades, 3));
    put(ground, cone, color('#ffffff'), x, high / 2 - 1, z);
  };
  for (let i = 0; i < 17; i++) {
    const angle = Math.PI + (i / 16 - 0.5) * 3.9;
    const away = 62 + random() * 6;
    raise(
      Math.sin(angle) * away,
      Math.cos(angle) * away,
      13 + random() * 5,
      10 + random() * 5,
      slopes[i % 2],
      false,
    );
  }
  for (let i = 0; i < 13; i++) {
    const angle = Math.PI + (i / 12 - 0.5) * 3.5;
    const away = 88 + random() * 8;
    raise(
      Math.sin(angle) * away,
      Math.cos(angle) * away,
      19 + random() * 7,
      24 + random() * 13,
      slopes[2 + (i % 2)],
      true,
    );
  }

  // Trodden paths from the campfire to every door.
  const earth = color('#d9bf8c');
  for (const house of houses)
    layBand(ground, trailTo(house, houses), (i) => 0.62 + 0.1 * Math.sin(i * 1.9), 0.012, earth);
  disc(SQUARE_RADIUS, earth, 0, 0.014, 0);
  disc(SQUARE_RADIUS - 0.7, color('#e2cb9b'), 0, 0.018, 0);

  // The creek with its plank bridge.
  const flow = Array.from({ length: 89 }, (_, i) => ({ x: (i - 44) * 1.4, z: 0 })).map(({ x }) => ({
    x,
    z: creekAt(x),
  }));
  layBand(
    ground,
    flow,
    (i) => CREEK_HALF + 0.3 + 0.12 * Math.sin(i * 1.3),
    0.022,
    color('#cdbb8b'),
  );
  layBand(ground, flow, () => CREEK_HALF, 0.028, color('#7cc7d8'));
  layBand(ground, flow, (i) => 0.75 + 0.2 * Math.sin(i * 0.9), 0.034, color('#5db3cb'));
  const wood = ['#b98a5b', '#c39666', '#ad7f52'].map(color);
  const over = creekAt(BRIDGE.x);
  for (let i = 0; i < 11; i++)
    put(
      things,
      new BoxGeometry(BRIDGE.half * 2 + 0.3, 0.1, 0.36),
      wood[i % 3],
      BRIDGE.x,
      0.02,
      over + (i - 5) * 0.39,
    );
  for (const side of [-1, 1]) {
    const x = BRIDGE.x + side * (BRIDGE.half + 0.12);
    for (const end of [-2, 0, 2])
      put(things, new CylinderGeometry(0.07, 0.08, 0.85, 6), wood[2], x, 0.42, over + end);
    put(things, new BoxGeometry(0.1, 0.1, 4.3), wood[0], x, 0.8, over);
  }
  plant(
    'rock',
    Array.from({ length: 24 }, () => {
      const x = (random() - 0.5) * 64;
      const side = random() < 0.5 ? -1 : 1;
      return {
        x,
        z: creekAt(x) + side * (CREEK_HALF + 0.15),
        turn: random() * 6,
        size: 0.6 + random() * 0.7,
      };
    }).filter(({ x }) => Math.abs(x - BRIDGE.x) > 2.4),
  );

  // The campfire: stones, crossed logs and trunks to sit on.
  const bark = color('#8a6242');
  const cutWood = color('#e3c396');
  const log = (x: number, y: number, z: number, turn: number, long: number, thick: number) => {
    const lay = (radius: number, length: number) =>
      new CylinderGeometry(radius, radius, length, 9).rotateZ(Math.PI / 2);
    put(things, lay(thick, long), bark, x, y, z, turn);
    put(things, lay(thick * 0.8, long + 0.03), cutWood, x, y, z, turn);
  };
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    put(
      things,
      new IcosahedronGeometry(0.24, 0).scale(1, 0.75, 1),
      color(i % 2 ? '#a9aaa6' : '#bcbdb7'),
      Math.sin(angle) * 0.86,
      0.12,
      Math.cos(angle) * 0.86,
      i,
    );
  }
  for (let i = 0; i < 3; i++) log(0, 0.16 + i * 0.07, 0, (i * Math.PI) / 3 + 0.3, 1.25, 0.11);
  for (const degrees of [90, 270, 215]) {
    const angle = (degrees * Math.PI) / 180;
    log(Math.sin(angle) * 2.6, 0.26, Math.cos(angle) * 2.6, angle, 1.7, 0.27);
  }

  // Lanterns around the campfire and at the bridge.
  const glow = color('#ffdf86');
  const lantern = (x: number, z: number) => {
    put(things, new CylinderGeometry(0.06, 0.08, 1.6, 6), bark, x, 0.8, z);
    put(things, new BoxGeometry(0.3, 0.34, 0.3), glow, x, 1.75, z);
    put(things, new ConeGeometry(0.32, 0.24, 4).rotateY(Math.PI / 4), bark, x, 2.03, z);
  };
  for (const [x, z] of [
    [-3.1, 2.6],
    [3.1, 2.6],
    [BRIDGE.x - 1.9, over + 2.6],
    [BRIDGE.x + 1.9, over - 2.6],
  ])
    lantern(x, z);

  // Trees, some with fruit.
  const trees = plantTrees();
  for (const [name, spots] of Object.entries(trees)) plant(name, spots);
  for (const [name, spots] of Object.entries(growForest())) plant(name, spots);
  const fruits = ['#e5564f', '#f5a742', '#f08db0'].map(color);
  trees['tree-b'].forEach(({ x, z, size }, i) => {
    for (const [side, up, out] of [
      [-0.42, 2.15, 0.72],
      [0.46, 2.35, 0.68],
      [0.02, 2.75, 0.66],
    ])
      put(
        things,
        new IcosahedronGeometry(0.13, 1),
        fruits[i % fruits.length],
        x + side * size,
        up * size,
        z + out * size,
      );
  });

  // Yards: a doorstep, a letter box, flowers and a bit of fence.
  const flowers = ['flower-a', 'flower-b', 'flower-c'];
  houses.forEach((house, h) => {
    disc(0.95, earth, house.door.x, 0.016, house.door.z - 0.25, 1.25);
    const front = house.depth / 2;
    const doorSide =
      (house.door.x - house.center.x) * Math.cos(house.rotation) -
      (house.door.z - house.center.z) * Math.sin(house.rotation);
    const box = besideHouse(house, doorSide - 1.25, front + 1.2);
    put(things, new CylinderGeometry(0.04, 0.04, 0.6, 6), color('#a9825c'), box.x, 0.3, box.z);
    put(
      things,
      new BoxGeometry(0.42, 0.27, 0.3),
      color(house.roof),
      box.x,
      0.72,
      box.z,
      house.rotation,
    );
    for (let i = 0; i < 9; i++) {
      const side = -house.width / 2 + 0.35 + (i / 8) * (house.width - 0.7);
      if (Math.abs(side - doorSide) < 0.8 || Math.abs(side - doorSide - 1.6) < 0.5) continue;
      plant(flowers[(h + i) % 3], [
        {
          ...besideHouse(house, side, front + 0.4 + (i % 2) * 0.22),
          turn: random() * 6,
          size: 0.85 + random() * 0.3,
        },
      ]);
    }
    const flank = h % 2 ? 1 : -1;
    plant('fence', [
      ...[0, 1].map((i) => ({
        ...besideHouse(house, flank * (house.width / 2 + 0.9), front - 0.6 - i * 1.7),
        turn: house.rotation + Math.PI / 2,
        size: 1,
      })),
    ]);
    plant('bush', [
      { ...besideHouse(house, -flank * (house.width / 2 + 0.7), front - 0.4), turn: h, size: 1.1 },
    ]);
  });
  // An empty lot is a small flower field until someone moves in.
  const fields = LOT_COUNT - houses.length;

  // Wild flowers, tufts of grass, mushrooms and stumps.
  const trails = houses.flatMap((house) => trailTo(house, houses));
  const isFree = (x: number, z: number) =>
    Math.abs(z - creekAt(x)) > CREEK_HALF + 0.7 &&
    Math.hypot(x, z) > SQUARE_RADIUS + 0.4 &&
    trails.every((point) => Math.hypot(point.x - x, point.z - z) > 1.1) &&
    houses.every(
      (house) =>
        Math.hypot(house.center.x - x, house.center.z - z) > 4.2 &&
        Math.hypot(house.door.x - x, house.door.z - z) > 2.4,
    );
  const caps = ['#e0604f', '#e88d4a'].map(color);
  for (let i = 0; i < 44 + fields * 3; i++) {
    const angle = random() * Math.PI * 2;
    const away = 5 + Math.sqrt(random()) * (edgeAt(angle) - 5);
    const kind = flowers[Math.floor(random() * 3)];
    for (let k = 0; k < 4; k++) {
      const x = Math.sin(angle) * away + (random() - 0.5) * 2.2;
      const z = Math.cos(angle) * away + (random() - 0.5) * 2.2;
      const size = 0.8 + random() * 0.4;
      const turn = random() * 6;
      if (!isFree(x, z)) continue;
      if (i % 4 === 3) {
        if (k === 0 && i % 8 === 3) {
          put(things, new CylinderGeometry(0.34, 0.42, 0.42, 9), bark, x, 0.21, z);
          put(things, new CylinderGeometry(0.3, 0.3, 0.02, 9), cutWood, x, 0.43, z);
        } else {
          const cap = new SphereGeometry(0.17 * size, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
          put(things, new CylinderGeometry(0.05, 0.07, 0.2, 6), color('#f3ead8'), x, 0.1, z);
          put(things, cap, caps[i % 3 ? 0 : 1], x, 0.17, z);
        }
      } else plant(i % 2 ? kind : 'grass', [{ x, z, turn, size }]);
    }
  }

  // The houses.
  for (const house of houses) {
    matrix.compose(
      at.set(house.center.x, 0, house.center.z),
      turned.setFromAxisAngle(UP, house.rotation),
      scale.setScalar(1),
    );
    for (const mesh of kit(`house-${house.kind}`)) {
      const isRoof = mesh.name === 'roof' || (mesh.material as Material).name === 'roof';
      things.add(mesh.geometry, matrix, isRoof ? color(house.roof) : undefined);
    }
  }

  const user = { value: new Vector3(0, 0, -1) };
  const stand = (pile: Pile, material: Material, casts: boolean) => {
    const mesh = new Mesh(keep(pile.build()), material);
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    root.add(mesh);
  };
  stand(ground, keep(new MeshLambertMaterial({ vertexColors: true })), false);
  stand(things, keep(seeThrough(new MeshLambertMaterial({ vertexColors: true }), user)), true);

  const fire = keep(
    new InstancedMesh(
      keep(new ConeGeometry(0.5, 1, 7).translate(0, 0.5, 0)),
      keep(new MeshBasicMaterial()),
      FLAMES + SPARKS,
    ),
  );
  const heat = ['#ff8a3c', '#ff9c3f', '#ffb347', '#ffc95c', '#ffe58a'].map(color);
  for (let i = 0; i < FLAMES + SPARKS; i++) fire.setColorAt(i, heat[i % heat.length]);
  fire.frustumCulled = false;
  root.add(fire);

  // Round shadows under people: far cheaper than drawing the shadow map again every frame.
  const people = houses.length + 1;
  const blobs = keep(
    new InstancedMesh(
      keep(new CircleGeometry(0.42, 20).rotateX(-Math.PI / 2)),
      keep(
        new MeshBasicMaterial({
          color: '#24503a',
          transparent: true,
          opacity: 0.26,
          depthWrite: false,
          side: DoubleSide,
        }),
      ),
      people,
    ),
  );
  blobs.frustumCulled = false;
  root.add(blobs);

  let skin: MeshLambertMaterial | undefined;
  return {
    root,
    shade(index, x, z) {
      blobs.setMatrixAt(index, matrix.makeTranslation(x, 0.08, z));
      blobs.instanceMatrix.needsUpdate = true;
    },
    dress(character) {
      character.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh) return;
        const map = (mesh.material as unknown as { map?: Texture | null }).map ?? null;
        skin ??= keep(new MeshLambertMaterial({ map }));
        mesh.material = skin;
        mesh.castShadow = mesh.receiveShadow = false;
        mesh.frustumCulled = false;
      });
    },
    reveal(camera, x, z) {
      user.value.set(x, 0.8, z).applyMatrix4(camera.matrixWorldInverse);
    },
    animate(seconds) {
      turned.identity();
      for (let i = 0; i < FLAMES; i++) {
        const angle = i * 2.4;
        const away = i ? 0.2 : 0;
        const high = (i ? 0.62 : 1.05) * (1 + 0.22 * Math.sin(seconds * 7 + i * 1.7));
        at.set(Math.sin(angle) * away, 0.2, Math.cos(angle) * away);
        fire.setMatrixAt(
          i,
          matrix.compose(at, turned, scale.set(i ? 0.4 : 0.6, high, i ? 0.4 : 0.6)),
        );
      }
      for (let i = 0; i < SPARKS; i++) {
        const t = (seconds * 0.45 + i / SPARKS) % 1;
        const angle = i * 2.4 + t * 1.5;
        at.set(
          Math.sin(angle) * (0.15 + t * 0.4),
          0.7 + t * 1.9,
          Math.cos(angle) * (0.15 + t * 0.4),
        );
        scale.setScalar(0.1 * (1 - t));
        fire.setMatrixAt(FLAMES + i, matrix.compose(at, turned, scale));
      }
      fire.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      root.removeFromParent();
      for (const item of owned) item.dispose();
    },
  };
}
