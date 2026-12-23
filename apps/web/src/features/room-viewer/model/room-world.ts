import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  Fog,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NotEqualStencilFunc,
  Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  ReplaceStencilOp,
  type Material,
  type Scene,
} from 'three';

/** Settings stored in a world model's `extras`. */
interface WorldSettings {
  /** Ground colour; missing for a world that floats, which has a sky colour instead. */
  ground?: string;
  sky?: string;
  /** Height above the ground its shadows lie on (a city's streets are raised). */
  shadowY?: number;
  /** Snow, petals or leaves. */
  fall?: { color: string; size: number; count: number; speed: number };
  stars?: number;
}

export interface RoomWorld {
  object: Object3D;
  enter: (scene: Scene) => void;
  /** Fits the haze to the camera's distance, so the room itself always stays clear. */
  setDistance: (distance: number) => void;
  frame: (delta: number) => void;
  /** Takes the world away and puts the plain backdrop back. */
  leave: () => void;
}

/** The ground lies just under the room's slab. */
const GROUND_Y = -0.5;
/** Share of the ground colour the room's lights add to a flat surface. */
const GROUND_LIGHT = 1.29;
/** Slope of the room's key light (position 7, 14, 9), which casts the shadows. */
const LIGHT_X = 7 / 14;
const LIGHT_Z = 9 / 14;
const FALL_AREA = 22;
const FALL_TOP = 13;
/** Nothing falls into the room, which has no roof. */
const ROOM_HALF = 6;

/**
 * Haze too far away to see. The scene always has haze: adding or removing it would make every
 * material of the room compile its shader again, which freezes the screen for a moment.
 */
export const CLEAR_AIR = [0xffffff, 1e5, 1e6] as const;

const worlds = new WeakMap<Object3D, RoomWorld>();

/** The world of a loaded model, built once per page so that coming back to it is instant. */
export function worldOf(piece: Object3D, still: boolean) {
  let world = worlds.get(piece);
  if (!world) worlds.set(piece, (world = buildWorld(piece, still)));
  return world;
}

/** Draws every copy of the same model at once; a world has hundreds of trees. */
function instances(piece: Object3D) {
  piece.updateMatrixWorld(true);
  const groups = new Map<string, Mesh[]>();
  piece.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const key = `${mesh.geometry.uuid}|${(mesh.material as Material).uuid}`;
    groups.set(key, [...(groups.get(key) ?? []), mesh]);
  });
  return [...groups.values()].map((meshes) => {
    const all = new InstancedMesh(meshes[0].geometry, meshes[0].material, meshes.length);
    meshes.forEach((mesh, index) => all.setMatrixAt(index, mesh.matrixWorld));
    return all;
  });
}

/** Flattens the models onto the ground along the light, which is far cheaper than a shadow map. */
function flatShadows(models: InstancedMesh[], height: number) {
  const flatten = new Matrix4().set(
    ...[1, -LIGHT_X, 0, height * LIGHT_X],
    ...[0, 0, 0, height],
    ...[0, -LIGHT_Z, 1, height * LIGHT_Z],
    ...[0, 0, 0, 1],
  );
  const material = new MeshBasicMaterial({
    color: 0x1c2838,
    transparent: true,
    opacity: 0.17,
    depthWrite: false,
    side: DoubleSide,
    // Each pixel is darkened once, however many shadows overlap there.
    stencilWrite: true,
    stencilRef: 1,
    stencilFunc: NotEqualStencilFunc,
    stencilZPass: ReplaceStencilOp,
  });
  return models.flatMap((model) => {
    model.computeBoundingBox();
    // Paths, ponds and streets lie flat on the ground.
    if (model.boundingBox!.max.y < height + 0.02) return [];
    const shadow = new InstancedMesh(model.geometry, material, model.count);
    const matrix = new Matrix4();
    for (let i = 0; i < model.count; i++) {
      model.getMatrixAt(i, matrix);
      shadow.setMatrixAt(i, matrix.premultiply(flatten));
    }
    return [shadow];
  });
}

function starField(count: number) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    // Even over a sphere far around the room.
    const y = Math.random() * 2 - 1;
    const angle = Math.random() * Math.PI * 2;
    const flat = Math.sqrt(1 - y * y);
    positions.set([Math.cos(angle) * flat * 150, y * 150, Math.sin(angle) * flat * 150], i * 3);
  }
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3));
  const material = new PointsMaterial({ color: 0xfff6d8, size: 2.5, sizeAttenuation: false });
  return new Points(geometry, material);
}

/** Snow, petals or leaves that keep falling around the room. */
function falling({ color, size, count, speed }: NonNullable<WorldSettings['fall']>) {
  const mesh = new InstancedMesh(
    new PlaneGeometry(size, size),
    new MeshBasicMaterial({ color, side: DoubleSide }),
    count,
  );
  mesh.frustumCulled = false;
  const place = () => (Math.random() * 2 - 1) * FALL_AREA;
  const flakes = Array.from({ length: count }, () => {
    let x = place();
    let z = place();
    while (Math.max(Math.abs(x), Math.abs(z)) < ROOM_HALF) [x, z] = [place(), place()];
    const drop = Math.random() * (FALL_TOP - GROUND_Y);
    return { x, z, y: GROUND_Y + drop, phase: Math.random() * 6, pace: 0.7 + Math.random() * 0.6 };
  });
  const at = new Object3D();
  const move = (delta: number) => {
    flakes.forEach((flake, index) => {
      flake.y -= delta * speed * flake.pace;
      flake.phase += delta * flake.pace;
      if (flake.y < GROUND_Y) flake.y = FALL_TOP;
      at.position.set(flake.x + Math.sin(flake.phase) * 0.5, flake.y, flake.z);
      at.rotation.set(flake.phase, flake.phase * 0.7, 0);
      at.updateMatrix();
      mesh.setMatrixAt(index, at.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  move(0);
  return { mesh, move };
}

/** Builds a world to stand around the room. */
export function buildWorld(piece: Object3D, still: boolean): RoomWorld {
  const settings = piece.userData as WorldSettings;
  const group = new Group();
  const models = instances(piece);
  group.add(...models);
  const backdrop = new Color(settings.ground ?? settings.sky ?? 0xffffff);
  let air: Fog | null = null;
  if (settings.ground) {
    backdrop.multiplyScalar(GROUND_LIGHT);
    backdrop.setRGB(Math.min(1, backdrop.r), Math.min(1, backdrop.g), Math.min(1, backdrop.b));
    const ground = new Mesh(
      new CircleGeometry(220, 48),
      new MeshBasicMaterial({ color: backdrop, fog: false }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = GROUND_Y;
    const shadows = flatShadows(models, GROUND_Y + (settings.shadowY ?? 0.045));
    group.add(ground, ...shadows);
  }
  if (settings.stars) group.add(starField(settings.stars));
  const fall = settings.fall && !still ? falling(settings.fall) : null;
  if (fall) group.add(fall.mesh);
  return {
    object: group,
    enter(scene) {
      scene.add(group);
      scene.background = backdrop;
      if (!settings.ground) return;
      air = (scene.fog ??= new Fog(...CLEAR_AIR)) as Fog;
      air.color.copy(backdrop);
    },
    setDistance(distance) {
      if (!air) return;
      air.near = distance + 7;
      air.far = distance + 47;
    },
    frame: (delta) => fall?.move(delta),
    leave() {
      const scene = group.parent as Scene | null;
      group.removeFromParent();
      if (scene) scene.background = null;
      if (air) [, air.near, air.far] = CLEAR_AIR;
      air = null;
    },
  };
}
