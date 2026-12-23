import {
  AnimationMixer,
  BufferAttribute,
  BufferGeometry,
  Group,
  LoopRepeat,
  MeshStandardMaterial,
  SRGBColorSpace,
  SkinnedMesh,
  TextureLoader,
  type AnimationAction,
  type Mesh,
  type Object3D,
  type TypedArray,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

import {
  AVATAR_OPTIONS,
  BOTTOM_PALETTE,
  HAIR_PALETTE,
  SKIN_PALETTE,
  TOP_PALETTE,
  type Avatar,
} from './avatar-options';
import { createHeadItems, fitHeadItem, type HeadItemId } from './head-items';
import { tuckUnderHat } from './santa-hat';

/*
 * Ported from the character-maker prototype. Each character model labels its head triangles
 * (`extras.tri`: B=base, E=eyes, M=mouth, H=hair, A=hair accessory, F=facial hair, N=nose)
 * and body triangles (`extras.btri`: S=skin, F=face, W/T/B=clothes, K=bottom trim, D=drop).
 * A new head is assembled from labelled parts of several models and recoloured by moving
 * UVs to cells of the shared 8×4 palette texture.
 */

const MODEL_DIR = '/models/characters/';
const MODEL_KEYS = [
  'female-a',
  'female-b',
  'female-c',
  'female-d',
  'female-e',
  'female-f',
  'male-a',
  'male-b',
  'male-c',
  'male-d',
  'male-e',
  'male-f',
  'male-g',
  'soldier',
] as const;
const PROP_FILES = { glasses: 'aid-glasses', sunglasses: 'aid-sunglasses' } as const;
const PROP_OFFSET: [number, number] = [0.1, 0.085];
/** The models' arms are long for the head size; the prototype scales them down. */
const ARM_SCALE = 0.8;

type PartGltf = GLTF & { tri: string; btri: string };
interface BodyData {
  vS: Uint8Array;
  vF: Uint8Array;
  vT: Uint8Array;
  vK: Uint8Array;
  uv0: Float32Array;
  skinColumn: number;
  topCell: string | null;
  bottomCell: string | null;
}

export interface AvatarAssets {
  models: Record<string, PartGltf>;
  /** Glasses, ready to hang from the head bone. */
  props: Record<Exclude<Avatar['prop'], 'none'>, Object3D>;
  headItems: Record<HeadItemId, Object3D>;
  material: MeshStandardMaterial;
}

let assetsPromise: Promise<AvatarAssets> | undefined;

/** Loads every character part once per page; later calls share the same promise. */
export function loadAvatarAssets(): Promise<AvatarAssets> {
  assetsPromise ??= (async () => {
    const loader = new GLTFLoader();
    const texture = await new TextureLoader().loadAsync(`${MODEL_DIR}colormap.png`);
    texture.flipY = false;
    texture.colorSpace = SRGBColorSpace;
    const material = new MeshStandardMaterial({ map: texture, roughness: 0.85, metalness: 0 });
    const load = async (file: string) => {
      const gltf = await loader.loadAsync(`${MODEL_DIR}${file}.glb`);
      gltf.scene.traverse((object) => {
        if ((object as Mesh).isMesh) {
          (object as Mesh).material = material;
          object.castShadow = true;
        }
      });
      const extras = (gltf.parser.json as { extras?: { tri?: string; btri?: string } }).extras;
      return Object.assign(gltf, { tri: extras?.tri ?? '', btri: extras?.btri ?? '' });
    };
    const entries = await Promise.all(
      MODEL_KEYS.map(async (key) => [key, await load(`character-${key}`)] as const),
    );
    const models = Object.fromEntries(entries) as Record<string, PartGltf>;
    for (const key of AVATAR_OPTIONS.body) prepareBody(models[key]);
    const [glasses, sunglasses] = await Promise.all([
      load(PROP_FILES.glasses),
      load(PROP_FILES.sunglasses),
    ]);
    for (const { scene } of [glasses, sunglasses]) scene.position.set(0, ...PROP_OFFSET);
    const props = { glasses: glasses.scene, sunglasses: sunglasses.scene };
    return { models, props, headItems: createHeadItems(material), material };
  })().catch((error: unknown) => {
    assetsPromise = undefined;
    throw error;
  });
  return assetsPromise;
}

const findPart = (root: Object3D, name: string) => root.getObjectByName(name);
const meshPart = (root: Object3D, name: string) => findPart(root, name) as Mesh;
const cellOf = (u: number, v: number): [number, number] => [Math.floor(v * 4), Math.floor(u * 8)];
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
/** Moves a UV into palette cell (row, column), keeping its position inside the cell. */
function moveUv(u: number, v: number, row: number, column: number): [number, number] {
  const fu = clamp(u * 8 - Math.floor(u * 8), 0.08, 0.92);
  const fv = clamp(v * 4 - Math.floor(v * 4), 0.04, 0.96);
  return [(column + fu) / 8, (row + fv) / 4];
}

const ATTRIBUTES = ['position', 'normal', 'uv', 'skinIndex', 'skinWeight'] as const;
type AttributeName = (typeof ATTRIBUTES)[number];

/** Builds a head geometry from labelled parts plus procedural eyes and mouths. */
export function buildHeadGeometry(assets: AvatarAssets, avatar: Partial<Avatar>): BufferGeometry {
  const { models } = assets;
  const parts: [string, string | undefined][] = [
    ['B', 'male-a'],
    ['E', avatar.eye],
    ['M', avatar.mouth],
    ['H', avatar.hair],
    ['F', avatar.beard],
    ['N', avatar.nose],
  ];
  const skin = SKIN_PALETTE[Number(avatar.skin)] ?? SKIN_PALETTE[1];
  const hairColor = HAIR_PALETTE[Number(avatar.hcol)] ?? null;
  const source = meshPart(models['male-a'].scene, 'head-mesh').geometry;
  const out: Record<AttributeName, number[]> = {
    position: [],
    normal: [],
    uv: [],
    skinIndex: [],
    skinWeight: [],
  };

  for (const [label, key] of parts) {
    if (!key || key === 'none' || !models[key]) continue;
    const model = models[key];
    const geometry = meshPart(model.scene, 'head-mesh').geometry;
    const index = geometry.index!.array;
    const attributes = geometry.attributes;
    const hairLike = label === 'H' || label === 'F';
    for (let t = 0; t < model.tri.length; t++) {
      const triangleLabel = model.tri[t];
      if (!(triangleLabel === label || (label === 'H' && triangleLabel === 'A'))) continue;
      for (let q = 0; q < 3; q++) {
        const i = index[t * 3 + q];
        for (const name of ATTRIBUTES) {
          const attribute = attributes[name];
          const size = attribute.itemSize;
          if (name === 'uv') {
            let u = attribute.array[i * 2];
            let v = attribute.array[i * 2 + 1];
            const [row, column] = cellOf(u, v);
            if ((label === 'B' || label === 'N') && row === 2 && column < 4)
              [u, v] = moveUv(u, v, skin[0], skin[1]);
            else if (hairColor && hairLike && triangleLabel !== 'A')
              [u, v] = moveUv(u, v, hairColor[0], hairColor[1]);
            out.uv.push(u, v);
          } else if (name === 'position' && avatar.head === 'santa-hat')
            out.position.push(
              ...tuckUnderHat([attribute.getX(i), attribute.getY(i), attribute.getZ(i)]),
            );
          else for (let c = 0; c < size; c++) out[name].push(attribute.array[i * size + c]);
        }
      }
    }
  }

  // Procedural faces are flat triangles drawn just in front of the head.
  const Z = 0.1605;
  const EYE_Y = 0.486;
  const EYE_X = 0.072;
  const MOUTH_Y = 0.418;
  const paletteCenter = (row: number, column: number): [number, number] => [
    (column * 2 + 0.5) / 16,
    (row + 0.5) / 4,
  ];
  const INK = paletteCenter(3, 3);
  const RED = paletteCenter(2, 7);
  type Point = [number, number];
  const triangle = (a: Point, b: Point, d: Point, uv: [number, number]) => {
    out.position.push(a[0], a[1], Z, b[0], b[1], Z, d[0], d[1], Z);
    for (let q = 0; q < 3; q++) {
      out.normal.push(0, 0, 1);
      out.uv.push(...uv);
      // Bone 6 is the head bone in every Mini Characters skeleton.
      out.skinIndex.push(6, 0, 0, 0);
      out.skinWeight.push(1, 0, 0, 0);
    }
  };
  const fan = (points: Point[], uv: [number, number]) => {
    for (let i = 1; i < points.length - 1; i++) triangle(points[0], points[i], points[i + 1], uv);
  };
  const ellipse = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    from: number,
    to: number,
    uv: [number, number],
    steps = 24,
  ) => {
    const points: Point[] = [[cx, cy]];
    for (let k = 0; k <= steps; k++) {
      const a = from + ((to - from) * k) / steps;
      points.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
    }
    fan(points, uv);
  };
  const stroke = (points: Point[], width: number, uv: [number, number]) => {
    for (let i = 0; i < points.length - 1; i++) {
      const [x0, y0] = points[i];
      const [x1, y1] = points[i + 1];
      const length = Math.hypot(x1 - x0, y1 - y0) || 1;
      const nx = (-(y1 - y0) / length) * (width / 2);
      const ny = ((x1 - x0) / length) * (width / 2);
      triangle([x0 + nx, y0 + ny], [x0 - nx, y0 - ny], [x1 - nx, y1 - ny], uv);
      triangle([x0 + nx, y0 + ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny], uv);
    }
    for (const [x, y] of [points[0], points[points.length - 1]])
      ellipse(x, y, width / 2, width / 2, 0, Math.PI * 2, uv, 10);
  };
  const arc = (cx: number, cy: number, r: number, from: number, to: number, steps = 10) =>
    Array.from({ length: steps + 1 }, (_, k): Point => {
      const a = from + ((to - from) * k) / steps;
      return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    });

  const roundEyes: Record<string, number> = {
    'round-s': 0.014,
    'round-m': 0.019,
    'round-l': 0.025,
  };
  const roundEye = roundEyes[avatar.eye ?? ''];
  if (roundEye)
    for (const cx of [-EYE_X, EYE_X]) ellipse(cx, EYE_Y, roundEye, roundEye, 0, Math.PI * 2, INK);
  const eyes: Record<string, () => void> = {
    'e-smile': () => {
      for (const cx of [-EYE_X, EYE_X])
        stroke(arc(cx, EYE_Y - 0.012, 0.022, 0.25 * Math.PI, 0.75 * Math.PI), 0.011, INK);
    },
    'e-oval': () => {
      for (const cx of [-EYE_X, EYE_X]) ellipse(cx, EYE_Y, 0.013, 0.024, 0, Math.PI * 2, INK);
    },
    'e-lash': () => {
      for (const side of [-1, 1]) {
        const cx = side * EYE_X;
        ellipse(cx, EYE_Y, 0.019, 0.019, 0, Math.PI * 2, INK);
        stroke(
          [
            [cx + side * 0.017, EYE_Y + 0.004],
            [cx + side * 0.03, EYE_Y + 0.011],
          ],
          0.006,
          INK,
        );
      }
    },
    'e-sleepy': () => {
      for (const cx of [-EYE_X, EYE_X])
        ellipse(cx, EYE_Y + 0.004, 0.021, 0.016, Math.PI, 2 * Math.PI, INK);
    },
    'e-wink': () => {
      ellipse(-EYE_X, EYE_Y, 0.019, 0.019, 0, Math.PI * 2, INK);
      stroke(arc(EYE_X, EYE_Y - 0.012, 0.022, 0.25 * Math.PI, 0.75 * Math.PI), 0.011, INK);
    },
  };
  eyes[avatar.eye ?? '']?.();
  const mouths: Record<string, () => void> = {
    'm-grin': () => ellipse(0, MOUTH_Y + 0.008, 0.032, 0.03, Math.PI, 2 * Math.PI, INK),
    'm-o': () => ellipse(0, MOUTH_Y, 0.012, 0.014, 0, Math.PI * 2, INK),
    'm-line': () =>
      stroke(
        [
          [-0.022, MOUTH_Y],
          [0.022, MOUTH_Y],
        ],
        0.009,
        INK,
      ),
    'm-cat': () => {
      stroke(arc(-0.013, MOUTH_Y + 0.006, 0.013, Math.PI, 2 * Math.PI, 8), 0.008, INK);
      stroke(arc(0.013, MOUTH_Y + 0.006, 0.013, Math.PI, 2 * Math.PI, 8), 0.008, INK);
    },
    'm-tongue': () => {
      ellipse(0, MOUTH_Y + 0.008, 0.03, 0.026, Math.PI, 2 * Math.PI, INK);
      ellipse(0.008, MOUTH_Y - 0.012, 0.011, 0.009, Math.PI, 2 * Math.PI, RED);
    },
  };
  mouths[avatar.mouth ?? '']?.();

  const geometry = new BufferGeometry();
  for (const name of ATTRIBUTES) {
    const attribute = source.attributes[name];
    const ArrayType = (attribute.array as TypedArray).constructor as new (
      values: number[],
    ) => TypedArray;
    geometry.setAttribute(
      name,
      new BufferAttribute(new ArrayType(out[name]), attribute.itemSize, attribute.normalized),
    );
  }
  return geometry;
}

/** Drops hidden body triangles once and records which vertices are skin, top or bottom. */
function prepareBody(model: PartGltf) {
  const geometry = meshPart(model.scene, 'body-mesh').geometry;
  if (geometry.userData.body) return;
  const labels = model.btri;
  const index = geometry.index!.array;
  const count = geometry.attributes.position.count;
  const data: BodyData = {
    vS: new Uint8Array(count),
    vF: new Uint8Array(count),
    vT: new Uint8Array(count),
    vK: new Uint8Array(count),
    uv0: (geometry.attributes.uv.array as Float32Array).slice(),
    skinColumn: -1,
    topCell: null,
    bottomCell: null,
  };
  const keep: number[] = [];
  for (let t = 0; t < index.length / 3; t++) {
    const label = labels[t] ?? '.';
    if (label === 'D') continue;
    for (let q = 0; q < 3; q++) {
      const i = index[t * 3 + q];
      keep.push(i);
      if (label === 'S') data.vS[i] = 1;
      if (label === 'F') data.vF[i] = 1;
      if (label === 'T') data.vT[i] = 1;
      if (label === 'K') data.vK[i] = 1;
    }
  }
  geometry.setIndex(keep);
  const uv = data.uv0;
  const skinCounts = [0, 0, 0, 0];
  for (let i = 0; i < count; i++)
    if (data.vS[i]) {
      const [row, column] = cellOf(uv[i * 2], uv[i * 2 + 1]);
      if (row === 2 && column < 4) skinCounts[column]++;
    }
  const most = Math.max(...skinCounts);
  data.skinColumn = most ? skinCounts.indexOf(most) : -1;
  const top = new Map<string, number>();
  const bottom = new Map<string, number>();
  for (let t = 0; t < index.length / 3; t++) {
    const label = labels[t] ?? '.';
    if (label !== 'T' && label !== 'B' && label !== 'W') continue;
    const i = index[t * 3];
    const key = cellOf(uv[i * 2], uv[i * 2 + 1]).join(',');
    const target = label === 'T' ? top : bottom;
    target.set(key, (target.get(key) ?? 0) + 1);
  }
  const mostCommon = (counts: Map<string, number>) =>
    [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  data.topCell = mostCommon(top);
  data.bottomCell = mostCommon(bottom);
  geometry.userData.body = data;
}

function recolorBody(geometry: BufferGeometry, avatar: Partial<Avatar>) {
  const data = geometry.userData.body as BodyData;
  const uv = geometry.attributes.uv.array as Float32Array;
  uv.set(data.uv0);
  const skinColumn = (SKIN_PALETTE[Number(avatar.skin)] ?? SKIN_PALETTE[1])[1];
  const top = TOP_PALETTE[Number(avatar.top)] ?? null;
  const bottom = BOTTOM_PALETTE[Number(avatar.bot)] ?? null;
  for (let i = 0; i < uv.length / 2; i++) {
    const u = data.uv0[i * 2];
    const v = data.uv0[i * 2 + 1];
    if (data.vS[i]) {
      [uv[i * 2], uv[i * 2 + 1]] = moveUv(u, v, 2, skinColumn);
      continue;
    }
    if (data.vF[i]) continue;
    const cell = cellOf(u, v).join(',');
    const upper = Boolean(data.vT[i]);
    if (top && upper && cell === data.topCell)
      [uv[i * 2], uv[i * 2 + 1]] = moveUv(u, v, top[0], top[1]);
    else if (bottom && !upper && (cell === data.bottomCell || data.vK[i]))
      [uv[i * 2], uv[i * 2 + 1]] = moveUv(u, v, bottom[0], bottom[1]);
  }
  geometry.attributes.uv.needsUpdate = true;
}

export type AvatarClip = 'idle' | 'walk' | 'sit';

export interface AvatarInstance {
  object: Group;
  /** Plays a looping clip such as `idle`, `walk` or `sit`. */
  play: (clip: AvatarClip) => void;
  update: (deltaSeconds: number) => void;
  dispose: () => void;
}

/** Creates an independent character; dispose it when it leaves the scene. */
export function createAvatar(assets: AvatarAssets, avatar: Avatar): AvatarInstance {
  const model = assets.models[avatar.body] ?? assets.models['male-a'];
  const root = cloneSkinned(model.scene);
  const group = new Group();
  group.add(root);

  const originalHead = meshPart(model.scene, 'head-mesh') as SkinnedMesh;
  const bodyHead = meshPart(root, 'head-mesh') as SkinnedMesh;
  bodyHead.visible = false;
  const body = meshPart(root, 'body-mesh') as SkinnedMesh;
  // Each instance gets its own UVs so two characters can wear different colours.
  const sourceBody = meshPart(model.scene, 'body-mesh').geometry;
  body.geometry = sourceBody.clone();
  body.geometry.userData = sourceBody.userData;
  recolorBody(body.geometry, avatar);

  const head = new SkinnedMesh(buildHeadGeometry(assets, avatar), assets.material);
  head.castShadow = true;
  head.frustumCulled = false;
  bodyHead.parent!.add(head);
  head.bind(body.skeleton, originalHead.bindMatrix.clone());

  if (avatar.prop !== 'none') {
    findPart(root, 'head')?.add(assets.props[avatar.prop].clone());
  }
  // A server older than head props sends none.
  if (avatar.head && avatar.head !== 'none') {
    const item = assets.headItems[avatar.head];
    findPart(root, 'head')?.add(fitHeadItem(avatar.head, item, head.geometry, assets.material));
  }

  const arms = ['arm-left', 'arm-right'].map((name) => findPart(root, name)).filter(Boolean);
  const mixer = new AnimationMixer(root);
  let action: AnimationAction | undefined;
  const play = (name: AvatarClip) => {
    const clip = model.animations.find((animation) => animation.name === name);
    if (!clip) return;
    const next = mixer.clipAction(clip);
    if (next === action) return;
    next.setLoop(LoopRepeat, Infinity).reset().play();
    if (action) next.crossFadeFrom(action, 0.25, false);
    action = next;
  };
  play('idle');

  return {
    object: group,
    play,
    update(delta) {
      for (const arm of arms) arm!.scale.set(1, 1, 1);
      mixer.update(delta);
      for (const arm of arms) arm!.scale.multiplyScalar(ARM_SCALE);
    },
    dispose() {
      mixer.stopAllAction();
      head.geometry.dispose();
      body.geometry.dispose();
      group.removeFromParent();
    },
  };
}
