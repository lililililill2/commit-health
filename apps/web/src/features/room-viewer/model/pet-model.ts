import {
  BufferAttribute,
  Color,
  ConeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { PetState, PetTemper } from './pet-follow';

/*
 * Pets are built and moved in code: each joint is a group named after it, facing +z with the feet
 * at y = 0, and `createPetBody` poses the joints from how the pet moves.
 */

type Gait = 'trot' | 'hop' | 'waddle';

interface PetKind extends PetTemper {
  gait: Gait;
  /** Tail wags a second (radians) and how far it swings. */
  wag: number;
  swing: number;
  build: () => Group;
}

type Vec3 = [number, number, number];

/** Shades a shape with one colour, so a whole joint is drawn as a single mesh. */
function tint(source: BufferGeometry, color: number) {
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.deleteAttribute('uv');
  const { r, g, b } = new Color(color);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}
const box = (size: Vec3, at: Vec3, color: number, radius = 0.35) =>
  tint(new RoundedBoxGeometry(...size, 3, Math.min(...size) * radius), color).translate(...at);
const ball = (size: Vec3, at: Vec3, color: number) =>
  tint(
    new SphereGeometry(
      0.5,
      ...(Math.max(...size) > 0.2 ? ([26, 18] as const) : ([14, 10] as const)),
    ),
    color,
  )
    .scale(...size)
    .translate(...at);

function rig() {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const root = new Group();
  const joint = (name: string, parent: Object3D, at: Vec3, shapes: BufferGeometry[] = []) => {
    const group = new Group();
    group.name = name;
    group.position.set(...at);
    group.userData.at = at;
    if (shapes.length) group.add(new Mesh(mergeGeometries(shapes), material));
    parent.add(group);
    return group;
  };
  return { root, joint };
}

const INK = 0x2f2a33;
const WHITE = 0xffffff;
const BLUSH = 0xf59a9a;

/** Open eyes with a glint, and the closed ones shown when blinking or asleep. */
function addEyes(
  joint: ReturnType<typeof rig>['joint'],
  head: Object3D,
  { x, y, z, size }: { x: number; y: number; z: number; size: number },
) {
  joint(
    'eyes',
    head,
    [0, y, z],
    [-1, 1].flatMap((side) => [
      ball([size, size * 1.2, size * 0.5], [side * x, 0, 0], INK),
      ball(
        [size * 0.36, size * 0.36, size * 0.2],
        [side * x + size * 0.18, size * 0.26, size * 0.2],
        WHITE,
      ),
    ]),
  );
  joint(
    'closed-eyes',
    head,
    [0, y, z],
    [-1, 1].map((side) =>
      tint(new TorusGeometry(size * 0.5, size * 0.12, 5, 10, Math.PI), INK)
        .rotateZ(Math.PI)
        .translate(side * x, size * 0.15, size * 0.05),
    ),
  );
}

interface FourLegs {
  fur: number;
  belly: number;
  paws: number;
  body: Vec3;
  head: Vec3;
  leg: number;
  ears: (side: number) => BufferGeometry[];
  earAt: Vec3;
  face: (depth: number) => BufferGeometry[];
  marks?: { head?: BufferGeometry[]; body?: BufferGeometry[] };
  tail: BufferGeometry[];
  tip?: { at: Vec3; shapes: BufferGeometry[] };
}

function fourLegs(look: FourLegs) {
  const { root, joint } = rig();
  const [width, height, length] = look.body;
  const [headWidth, headHeight, headDepth] = look.head;
  // The body turns around its hips, so sitting lowers the back and lifts the chest.
  const body = joint(
    'body',
    root,
    [0, look.leg, -length * 0.32],
    [
      box(look.body, [0, height / 2 - 0.03, length * 0.32], look.fur, 0.42),
      ball(
        [width * 0.7, height * 0.72, length * 0.24],
        [0, height * 0.38, length * 0.735],
        look.belly,
      ),
      ...(look.marks?.body ?? []),
    ],
  );
  const head = joint(
    'head',
    body,
    [0, height * 0.82, length * 0.72],
    [
      box(look.head, [0, headHeight * 0.36, headDepth * 0.12], look.fur, 0.4),
      ...look.face(headDepth * 0.62).map((shape) => shape.translate(0, headHeight * 0.36, 0)),
      ...(look.marks?.head ?? []),
    ],
  );
  addEyes(joint, head, {
    x: headWidth * 0.25,
    y: headHeight * 0.42,
    z: headDepth * 0.615,
    size: headWidth * 0.135,
  });
  for (const [name, side] of [
    ['ear-left', 1],
    ['ear-right', -1],
  ] as const)
    joint(name, head, [look.earAt[0] * side, look.earAt[1], look.earAt[2]], look.ears(side));
  for (const [name, side, z] of [
    ['leg-front-left', 1, length * 0.68],
    ['leg-front-right', -1, length * 0.68],
    ['leg-back-left', 1, 0],
    ['leg-back-right', -1, 0],
  ] as const)
    joint(
      name,
      body,
      [side * width * 0.29, 0.03, z],
      [
        box([0.14, look.leg + 0.05, 0.15], [0, -look.leg / 2, 0], look.fur, 0.4),
        box([0.155, 0.075, 0.18], [0, -look.leg + 0.01, 0.012], look.paws, 0.45),
      ],
    );
  const tail = joint('tail', body, [0, height * 0.62, -length * 0.16], look.tail);
  if (look.tip) joint('tail-tip', tail, look.tip.at, look.tip.shapes);
  return root;
}

function cat() {
  const fur = 0xf2a65a;
  const stripe = 0xd9803a;
  const cream = 0xfff1dc;
  return fourLegs({
    fur,
    belly: cream,
    paws: cream,
    body: [0.4, 0.36, 0.62],
    head: [0.6, 0.48, 0.46],
    leg: 0.2,
    earAt: [0.19, 0.36, 0.03],
    ears: () => [
      tint(new ConeGeometry(0.125, 0.22, 4), fur)
        .rotateY(Math.PI / 4)
        .scale(1, 1, 0.62)
        .translate(0, 0.08, 0),
      tint(new ConeGeometry(0.075, 0.14, 4), BLUSH)
        .rotateY(Math.PI / 4)
        .scale(1, 1, 0.5)
        .translate(0, 0.065, 0.032),
    ],
    face: (z) => [
      ball([0.15, 0.13, 0.1], [0.055, -0.09, z - 0.015], cream),
      ball([0.15, 0.13, 0.1], [-0.055, -0.09, z - 0.015], cream),
      ball([0.055, 0.04, 0.04], [0, -0.045, z + 0.03], 0xe8746f),
      ball([0.09, 0.05, 0.02], [0.215, -0.065, z - 0.012], BLUSH),
      ball([0.09, 0.05, 0.02], [-0.215, -0.065, z - 0.012], BLUSH),
    ],
    marks: {
      head: [-0.1, 0, 0.1].map((x) =>
        box([0.045, 0.05, x ? 0.16 : 0.24], [x, 0.385, 0.13], stripe, 0.45),
      ),
      body: [0.02, 0.18, 0.34].map((z) => box([0.3, 0.05, 0.07], [0, 0.306, z], stripe, 0.45)),
    },
    tail: [box([0.09, 0.32, 0.09], [0, 0.13, 0], fur, 0.48)],
    tip: {
      at: [0, 0.27, 0],
      shapes: [
        box([0.09, 0.16, 0.09], [0, 0.05, 0], fur, 0.48),
        box([0.096, 0.13, 0.096], [0, 0.15, 0], stripe, 0.48),
      ],
    },
  });
}

function dog() {
  const fur = 0xd99a5b;
  const cream = 0xfff3e2;
  const brown = 0x9b6236;
  return fourLegs({
    fur,
    belly: cream,
    paws: cream,
    body: [0.44, 0.4, 0.68],
    head: [0.6, 0.5, 0.46],
    leg: 0.23,
    earAt: [0.29, 0.34, 0.02],
    // Floppy ears hang from the top of the head.
    ears: (side) => [box([0.1, 0.32, 0.2], [side * 0.03, -0.13, 0], brown, 0.45)],
    face: (z) => [
      box([0.28, 0.2, 0.16], [0, -0.09, z + 0.01], cream, 0.42),
      box([0.1, 0.075, 0.06], [0, -0.02, z + 0.08], INK, 0.45),
      box([0.085, 0.09, 0.03], [0, -0.19, z + 0.055], 0xf07f86, 0.45),
      ball([0.13, 0.36, 0.08], [0, 0.07, z - 0.022], cream),
    ],
    marks: {
      // A red collar with a tag.
      body: [
        tint(new TorusGeometry(0.17, 0.035, 8, 18), 0xe4574f)
          .rotateX(0.5)
          .translate(0, 0.34, 0.5),
        ball([0.09, 0.09, 0.04], [0, 0.2, 0.62], 0xffcf4d),
      ],
    },
    tail: [box([0.1, 0.26, 0.1], [0, 0.1, 0], fur, 0.48)],
    tip: { at: [0, 0.2, 0], shapes: [box([0.105, 0.15, 0.105], [0, 0.04, 0], cream, 0.48)] },
  });
}

function rabbit() {
  const fur = 0xf7f1ec;
  const pink = 0xf6b1b6;
  return fourLegs({
    fur,
    belly: WHITE,
    paws: WHITE,
    body: [0.4, 0.38, 0.52],
    head: [0.5, 0.45, 0.42],
    leg: 0.15,
    earAt: [0.115, 0.36, -0.02],
    ears: () => [
      box([0.13, 0.46, 0.075], [0, 0.2, 0], fur, 0.48),
      box([0.07, 0.34, 0.03], [0, 0.2, 0.032], pink, 0.48),
    ],
    face: (z) => [
      ball([0.12, 0.1, 0.08], [0.045, -0.085, z - 0.02], WHITE),
      ball([0.12, 0.1, 0.08], [-0.045, -0.085, z - 0.02], WHITE),
      ball([0.05, 0.036, 0.035], [0, -0.045, z + 0.02], 0xe8848c),
      ball([0.09, 0.05, 0.02], [0.18, -0.07, z - 0.012], pink),
      ball([0.09, 0.05, 0.02], [-0.18, -0.07, z - 0.012], pink),
    ],
    tail: [ball([0.18, 0.18, 0.16], [0, 0, -0.02], WHITE)],
  });
}

interface TwoLegs {
  coat: number;
  belly: number;
  feet: number;
  body: Vec3;
  head: Vec3;
  bill: BufferGeometry[];
  face?: BufferGeometry[];
  tail: BufferGeometry[];
  extra?: BufferGeometry[];
}

function twoLegs(look: TwoLegs) {
  const { root, joint } = rig();
  const [width, height, depth] = look.body;
  const [headWidth, headHeight, headDepth] = look.head;
  const leg = 0.09;
  const body = joint(
    'body',
    root,
    [0, leg, 0],
    [
      box(look.body, [0, height / 2, 0], look.coat, 0.46),
      // Its rim stands clear of the coat, so the edge is a clean curve.
      ball(
        [width * 0.76, height * 0.84, depth * 0.36],
        [0, height * 0.45, depth * 0.38],
        look.belly,
      ),
    ],
  );
  const head = joint(
    'head',
    body,
    [0, height * 0.86, depth * 0.06],
    [
      box(look.head, [0, headHeight * 0.42, 0], look.coat, 0.44),
      ...(look.face ?? []),
      ...look.bill,
      ...(look.extra ?? []),
    ],
  );
  addEyes(joint, head, {
    x: headWidth * 0.27,
    y: headHeight * 0.5,
    z: headDepth * 0.5,
    size: headWidth * 0.14,
  });
  for (const [name, side] of [
    ['wing-left', 1],
    ['wing-right', -1],
  ] as const)
    joint(
      name,
      body,
      [side * width * 0.47, height * 0.72, 0],
      [box([0.09, height * 0.56, depth * 0.55], [side * 0.02, -height * 0.22, 0], look.coat, 0.48)],
    );
  for (const [name, side] of [
    ['leg-back-left', 1],
    ['leg-back-right', -1],
  ] as const)
    joint(
      name,
      root,
      [side * width * 0.25, leg + 0.02, 0.02],
      [box([0.17, 0.065, 0.25], [0, -leg + 0.015, 0.05], look.feet, 0.45)],
    );
  joint('tail', body, [0, height * 0.24, -depth * 0.46], look.tail);
  return root;
}

function duck() {
  const down = 0xffd95a;
  const orange = 0xf58a33;
  return twoLegs({
    coat: down,
    belly: 0xffe998,
    feet: orange,
    body: [0.5, 0.42, 0.56],
    head: [0.46, 0.42, 0.42],
    bill: [
      box([0.24, 0.06, 0.18], [0, 0.125, 0.26], orange, 0.48),
      box([0.2, 0.045, 0.13], [0, 0.085, 0.24], 0xdf7426, 0.48),
      ball([0.08, 0.045, 0.02], [0.175, 0.13, 0.205], BLUSH),
      ball([0.08, 0.045, 0.02], [-0.175, 0.13, 0.205], BLUSH),
    ],
    extra: [-0.05, 0.03].map((x, i) =>
      box([0.045, 0.13, 0.045], [0, 0, 0], down, 0.48)
        .rotateZ(i ? -0.45 : 0.25)
        .translate(x, 0.41, -0.02),
    ),
    tail: [box([0.2, 0.09, 0.2], [0, 0, 0], down, 0.48).rotateX(0.6).translate(0, 0.05, -0.05)],
  });
}

function penguin() {
  const navy = 0x46557a;
  return twoLegs({
    coat: navy,
    belly: 0xfafcff,
    feet: 0xf5a13d,
    body: [0.52, 0.5, 0.46],
    head: [0.5, 0.42, 0.42],
    // A heart-shaped white face.
    face: [
      ball([0.26, 0.3, 0.14], [0.095, 0.19, 0.155], 0xfafcff),
      ball([0.26, 0.3, 0.14], [-0.095, 0.19, 0.155], 0xfafcff),
      ball([0.36, 0.2, 0.14], [0, 0.12, 0.155], 0xfafcff),
    ],
    bill: [
      box([0.12, 0.07, 0.12], [0, 0.135, 0.255], 0xf5a13d, 0.45),
      ball([0.08, 0.045, 0.02], [0.155, 0.12, 0.218], BLUSH),
      ball([0.08, 0.045, 0.02], [-0.155, 0.12, 0.218], BLUSH),
    ],
    tail: [box([0.16, 0.07, 0.14], [0, 0, 0], navy, 0.48).rotateX(-0.3).translate(0, -0.03, -0.04)],
  });
}

/** Every pet sold in the shop, by its item id. */
const PETS: Readonly<Record<string, PetKind>> = {
  'pet-cat': {
    gait: 'trot',
    speed: 3.3,
    reaction: 0.4,
    gap: 1.35,
    wag: 1.8,
    swing: 0.4,
    build: cat,
  },
  'pet-dog': {
    gait: 'trot',
    speed: 3.5,
    reaction: 0.2,
    gap: 1.25,
    wag: 13,
    swing: 0.55,
    build: dog,
  },
  'pet-rabbit': {
    gait: 'hop',
    speed: 3.3,
    reaction: 0.35,
    gap: 1.35,
    wag: 9,
    swing: 0.12,
    build: rabbit,
  },
  'pet-duck': {
    gait: 'waddle',
    speed: 3,
    reaction: 0.3,
    gap: 1.25,
    wag: 7,
    swing: 0.2,
    build: duck,
  },
  'pet-penguin': {
    gait: 'waddle',
    speed: 2.9,
    reaction: 0.4,
    gap: 1.25,
    wag: 5,
    swing: 0.15,
    build: penguin,
  },
};
/** Room units per model unit: the ears reach about the owner's chest. */
export const PET_SCALE = 1.15;

export const petTemper = (id: string): PetTemper => PETS[id];

/** The pet's model for a shop item id, or null when the item is no pet. */
export function buildPet(id: string): Object3D | null {
  if (!Object.hasOwn(PETS, id)) return null;
  const pet = new Group();
  pet.add(PETS[id].build());
  pet.userData.pet = id;
  pet.traverse((object) => {
    object.castShadow = object.receiveShadow = true;
  });
  return pet;
}

const clamp = (value: number, most: number) => Math.max(-most, Math.min(most, value));

/** Poses a pet's joints. Call `pose` every frame with where the owner's face is from here. */
export function createPetBody(pet: Object3D, random: () => number = Math.random) {
  const { gait, wag, swing } = PETS[pet.userData.pet as string];
  const get = (name: string) => pet.getObjectByName(name);
  const body = get('body')!;
  const head = get('head')!;
  const eyes = get('eyes')!;
  const closedEyes = get('closed-eyes')!;
  const tail = get('tail')!;
  const tip = get('tail-tip');
  const ears = [get('ear-left'), get('ear-right')];
  const wings = [get('wing-left'), get('wing-right')];
  const front = [get('leg-front-left'), get('leg-front-right')];
  const back = [get('leg-back-left')!, get('leg-back-right')!];
  const home = (joint: Object3D) => joint.userData.at as Vec3;

  let time = random() * 10;
  let phase = 0;
  let travelled: number | null = null;
  let pace = 0;
  let sit = 0;
  let lie = 0;
  let lean = 0;
  let yaw = 0;
  let pitch = 0;
  let wagPhase = 0;
  let blinkIn = 2;
  let glanceIn = 3;
  /** Where it looks while resting: the owner, or somewhere else for a moment. */
  let glance: number | null = null;

  return {
    pose(
      state: Readonly<PetState>,
      look: { yaw: number; pitch: number },
      delta: number,
      calm: boolean,
    ) {
      const ease = (rate: number) => (calm ? 1 : 1 - Math.exp(-delta * rate));
      time += calm ? 0 : delta;
      const moved = travelled === null ? 0 : Math.max(0, state.travelled - travelled);
      travelled = state.travelled;
      const speed = delta > 0 && !calm ? moved / delta : 0;
      const turning = calm ? 0 : Math.abs(state.turning);
      // Steps follow the ground covered, so the feet do not slide; turning on the spot steps too.
      const stride = gait === 'hop' ? 0.8 : gait === 'trot' ? 0.88 : 0.5;
      phase += (moved / stride) * Math.PI * 2 + (speed < 0.3 ? turning * delta * 2.2 : 0);
      pace += (Math.min(1, Math.max(speed / 1.4, turning / 9)) - pace) * ease(10);
      const settled = state.rest > 1.1;
      sit += ((settled && !state.asleep ? 1 : 0) - sit) * ease(settled ? 5 : 11);
      lie += ((state.asleep ? 1 : 0) - lie) * ease(state.asleep ? 3 : 9);
      lean += (clamp(state.turning * speed * 0.012, 0.16) - lean) * ease(8);
      const breath = calm ? 0 : Math.sin(time * (state.asleep ? 1.6 : 2.6));

      // Legs, height and tilt of the body for each way of moving.
      const wave = Math.sin(phase);
      let lift = 0;
      let tilt = 0;
      let roll = 0;
      let frontSwing: Vec3 = [0, 0, 0];
      let backSwing: Vec3 = [0, 0, 0];
      if (gait === 'hop') {
        const air = Math.max(0, wave);
        lift = air * 0.2 * pace;
        tilt = -Math.cos(phase) * 0.26 * pace * (wave > 0 ? 1 : 0.25);
        const reach = Math.cos(phase) * pace;
        frontSwing = [-reach * 0.7, -reach * 0.7, 0];
        backSwing = [reach * 0.9, reach * 0.9, 0];
      } else if (gait === 'trot') {
        lift = Math.abs(Math.cos(phase)) * 0.035 * pace;
        tilt = Math.sin(phase * 2) * 0.03 * pace;
        // Diagonal legs move together.
        frontSwing = [wave * 0.75 * pace, -wave * 0.75 * pace, 0];
        backSwing = [-wave * 0.75 * pace, wave * 0.75 * pace, 0];
      } else {
        lift = Math.abs(wave) * 0.045 * pace;
        roll = wave * 0.17 * pace;
        tilt = 0.08 * pace;
        backSwing = [wave * 0.55 * pace, -wave * 0.55 * pace, 0];
      }

      const [, hip] = home(body);
      if (gait === 'waddle') {
        // Birds sit straight down on their feet.
        const down = Math.max(sit, lie);
        body.position.y = hip + lift - down * (hip - 0.015);
        body.rotation.set(tilt, 0, roll - lean);
        back.forEach((leg, i) => {
          leg.rotation.x = backSwing[i];
          leg.position.y = home(leg)[1] + Math.max(0, i ? -wave : wave) * 0.05 * pace;
          leg.position.z = home(leg)[2] + down * 0.1;
        });
        wings.forEach((wing, i) => {
          const side = i ? -1 : 1;
          wing!.rotation.z = side * (0.12 + pace * (0.35 + Math.abs(wave) * 0.35) + breath * 0.015);
        });
      } else {
        const sitTilt = -0.52;
        body.position.y = hip + lift - sit * (hip - 0.085) - lie * (hip - 0.03);
        body.rotation.set(tilt + sit * sitTilt, 0, roll - lean);
        front.forEach((leg, i) => {
          leg!.rotation.x = frontSwing[i] - sit * sitTilt - lie * 1.35;
          // The chest is higher when sitting, so the front legs stretch to the floor.
          leg!.scale.y = 1 + sit * (gait === 'hop' ? 0.75 : 0.42);
        });
        back.forEach((leg, i) => {
          leg.rotation.x = backSwing[i] - sit * (1.45 + sitTilt) - lie * 1.35;
          leg.position.x = home(leg)[0] * (1 + sit * 0.35 + lie * 0.3);
        });
      }
      body.scale.set(1 + breath * 0.008, 1 + breath * 0.014, 1);

      // The head looks at the owner while resting, ahead while on the move.
      glanceIn -= delta;
      if (glanceIn < 0 && !calm) {
        glance = glance === null && random() < 0.5 ? (random() - 0.5) * 1.8 : null;
        glanceIn = glance === null ? 2.5 + random() * 4 : 0.8 + random() * 1.4;
      }
      const attentive = (1 - Math.min(1, pace * 1.6)) * (1 - lie);
      const yawGoal =
        clamp(glance ?? look.yaw, 0.95) * attentive + clamp(state.turning * 0.09, 0.4) * pace;
      const pitchGoal = (glance === null ? clamp(look.pitch, 0.42) : 0) * attentive;
      yaw += (yawGoal - yaw) * ease(6);
      pitch += (pitchGoal - pitch) * ease(6);
      const [headX, headY, headZ] = home(head);
      const four = gait !== 'waddle';
      head.position.set(headX, headY - lie * (four ? 0.16 : 0.04), headZ + lie * (four ? 0.05 : 0));
      head.rotation.set(
        -pitch - body.rotation.x * 0.9 + Math.sin(phase * 2) * 0.04 * pace + lie * 0.12,
        yaw,
        // A curious tilt while glancing about, and the head stays level in a waddle.
        -body.rotation.z * 0.7 + (glance !== null ? 0.12 * attentive : 0) + lie * 0.1,
        'YXZ',
      );

      blinkIn -= delta;
      if (blinkIn < -0.13) blinkIn = 1.8 + random() * 3.5;
      const shut = (blinkIn < 0 && !calm) || lie > 0.5;
      eyes.visible = !shut;
      closedEyes.visible = shut;

      // Wags fastest on the move and when looking at its owner.
      const joy = state.asleep ? 0.12 : 0.55 + 0.45 * Math.max(pace, glance === null ? sit : 0);
      wagPhase += calm ? 0 : delta * wag * joy;
      const sway = Math.sin(wagPhase) * swing * (state.asleep ? 0.25 : 1);
      if (gait === 'trot') {
        // Held up behind; laid along the floor when sitting or asleep.
        tail.rotation.set(-0.55 - pace * 0.25 - sit * 0.75 - lie, 0, sway, 'YXZ');
        tail.rotation.y = (sit + lie) * (0.5 + sway);
        if (tip) tip.rotation.set(0.35, 0, Math.sin(wagPhase - 0.9) * swing * 0.9);
      } else tail.rotation.y = sway;

      ears.forEach((ear, i) => {
        if (!ear) return;
        const side = i ? -1 : 1;
        const twitch = !calm && Math.sin(time * 1.3 + i * 2.1) > 0.985 ? 0.25 : 0;
        if (gait === 'hop') {
          // Long ears trail behind each hop and droop in sleep.
          ear.rotation.set(
            -0.12 - lift * 2.2 - pace * 0.35 - lie * 0.9,
            0,
            side * (-0.12 - twitch),
          );
        } else if (pet.userData.pet === 'pet-dog') {
          ear.rotation.z = side * (0.1 + Math.abs(wave) * 0.35 * pace + twitch);
        } else ear.rotation.set(-lie * 0.2, 0, side * (-0.16 - twitch));
      });
    },
  };
}

export type PetBody = ReturnType<typeof createPetBody>;
