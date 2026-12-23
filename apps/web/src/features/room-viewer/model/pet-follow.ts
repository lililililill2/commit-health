import type { FloorPoint } from './floor-grid';

/*
 * How a pet moves after its owner, without anything drawn: the same numbers can be tested and
 * then given to the 3D model. Distances are room units, angles radians with 0 along +z.
 */

/** What the pet knows about the floor. */
export interface PetFloor {
  isFree(point: FloorPoint): boolean;
  /** Nothing stands between the two points. */
  isStraight(from: FloorPoint, to: FloorPoint): boolean;
  /** Turning points around the furniture; empty when it is already there. */
  plan(from: FloorPoint, to: FloorPoint): FloorPoint[];
}

export interface PetTemper {
  /** Fastest run; quicker than the owner walks, so it catches up. */
  speed: number;
  /** Seconds before it notices that the owner left. */
  reaction: number;
  /** Room it leaves behind a walking owner. */
  gap: number;
}

export interface PetOwner extends FloorPoint {
  heading: number;
}

export interface PetState extends FloorPoint {
  heading: number;
  speed: number;
  /** Distance moved in all, which the steps are timed by. */
  travelled: number;
  /** Radians turned a second, for steps while turning on the spot. */
  turning: number;
  /** Seconds since it last moved. */
  rest: number;
  /** Curled up for a nap until the owner leaves. */
  asleep: boolean;
}

const ACCELERATION = 6;
const BRAKING = 7;
const TURN_SPEED = 7.5;
const STROLL_SPEED = 1.1;
/** Middle to middle, how close it comes to its owner before stepping aside. */
export const PERSONAL_SPACE = 0.95;
/** A still owner further off than this is walked over to. */
const TOO_FAR = 2.7;
const CRUMB = 0.25;
const ARRIVED = 0.06;
/** An owner moving further than this in one frame was put somewhere else, not walking. */
const JUMP = 0.4;
/** Naps after this many short strolls around a still owner. */
const STROLLS_BEFORE_NAP = 2;

const distanceOf = (a: FloorPoint, b: FloorPoint) => Math.hypot(b.x - a.x, b.z - a.z);
/** The shorter way round from one angle to another. */
export const turnBetween = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** How close the straight way between two points comes to the owner. */
function passesBy(owner: PetOwner, from: FloorPoint, to: FloorPoint) {
  const x = to.x - from.x;
  const z = to.z - from.z;
  const along = ((owner.x - from.x) * x + (owner.z - from.z) * z) / (x * x + z * z || 1);
  const t = Math.max(0, Math.min(1, along));
  return Math.hypot(from.x + x * t - owner.x, from.z + z * t - owner.z);
}

/**
 * A free place next to the owner: close to where the pet already is, beside the owner rather than
 * right in front of the feet, and not hidden from the camera (at angle [view]) by the owner or
 * furniture. Places it would have to push past the owner for come last.
 */
export function placeBeside(
  owner: PetOwner,
  from: FloorPoint,
  view: number,
  floor: PetFloor,
): FloorPoint | null {
  let best: FloorPoint | null = null;
  let bestScore = Infinity;
  // Furniture this close on the camera's side would cover the pet.
  const covered = (point: FloorPoint) =>
    [0.4, 0.8, 1.2].some(
      (away) =>
        !floor.isFree({
          x: point.x + Math.sin(view) * away,
          z: point.z + Math.cos(view) * away,
        }),
    );
  for (const radius of [1.25, 1.5, 1.8, 2.2])
    for (let k = 0; k < 16; k++) {
      const angle = (k / 16) * Math.PI * 2;
      const point = {
        x: owner.x + Math.sin(angle) * radius,
        z: owner.z + Math.cos(angle) * radius,
      };
      if (!floor.isFree(point)) continue;
      const toCamera = Math.cos(turnBetween(view, angle));
      const ahead = Math.cos(turnBetween(owner.heading, angle));
      const score =
        distanceOf(from, point) * 0.5 +
        radius * 0.8 +
        (toCamera < -0.3 ? 1.4 : 0) +
        (toCamera > 0.85 ? 0.5 : 0) +
        (covered(point) ? 1 : 0) +
        (passesBy(owner, from, point) < PERSONAL_SPACE * 0.8 ? 1.6 : 0) +
        (ahead > 0.6 ? 0.5 : 0);
      if (score < bestScore) {
        bestScore = score;
        best = point;
      }
    }
  return best;
}

/** A pet's walk: call `update` every frame and draw the returned state. */
export function createFollower(temper: PetTemper, random: () => number = Math.random) {
  const pet: PetState = {
    x: 0,
    z: 0,
    heading: 0,
    speed: 0,
    travelled: 0,
    turning: 0,
    rest: 0,
    asleep: false,
  };
  /** Points still ahead: the owner's footsteps while following, else the way to a place. */
  let path: FloorPoint[] = [];
  let mode: 'rest' | 'follow' | 'approach' | 'stroll' = 'rest';
  let last: PetOwner | null = null;
  let walkedFor = 0;
  let stillFor = 0;
  let faceTo: number | null = null;
  /** It has chosen which way to sit since it last moved. */
  let settled = false;
  let nextStroll = 0;
  /** Seconds until it looks for a place again, so a crowded room is not searched every frame. */
  let searchIn = 0;
  let strolls = 0;
  /** Seconds it has been trying to walk without getting anywhere. */
  let stuckFor = 0;

  const settle = (view: number, owner: PetOwner) => {
    mode = 'rest';
    path = [];
    stuckFor = 0;
    settled = true;
    // Mostly toward the camera so its face shows, leaning toward the owner.
    const toOwner = Math.atan2(owner.x - pet.x, owner.z - pet.z);
    const lean = turnBetween(view, toOwner);
    faceTo = view + Math.max(-0.7, Math.min(0.7, lean));
    nextStroll = 7 + random() * 8;
  };

  const goTo = (point: FloorPoint, floor: PetFloor, next: 'approach' | 'stroll') => {
    path = floor.isStraight(pet, point) ? [point] : floor.plan(pet, point);
    if (!path.length) return false;
    mode = next;
    faceTo = null;
    return true;
  };

  const turnToward = (goal: number, delta: number) => {
    const most = TURN_SPEED * delta;
    const turn = turnBetween(pet.heading, goal);
    const step = Math.max(-most, Math.min(most, turn * Math.min(1, delta * 9)));
    pet.heading += step;
    pet.turning = delta > 0 ? step / delta : 0;
    return Math.abs(turn);
  };

  const moveBy = (x: number, z: number) => {
    pet.x += x;
    pet.z += z;
  };

  /** Takes a frame's step along the path; stops [gap] short of its end. */
  const walk = (delta: number, floor: PetFloor, gap: number, fastest: number) => {
    // Cut across to the furthest footstep in plain sight, the way animals take corners.
    let seen = path.length - 1;
    while (seen > 0 && !floor.isStraight(pet, path[seen])) seen -= 1;
    if (seen > 0) path.splice(0, seen);
    else if (path.length > 1 && distanceOf(pet, path[0]) < 0.12) path.shift();
    const next = path[0];
    let left = distanceOf(pet, next) - gap;
    for (let i = 1; i < path.length; i++) left += distanceOf(path[i - 1], path[i]);

    const goal = Math.atan2(next.x - pet.x, next.z - pet.z);
    const off = left > ARRIVED ? turnToward(goal, delta) : 0;
    // Slows into turns, and turns on the spot when the way is behind it.
    const aligned = Math.max(0, Math.cos(off));
    const wanted = left > ARRIVED ? Math.min(fastest, Math.sqrt(2 * 5 * left)) * aligned : 0;
    pet.speed +=
      wanted > pet.speed
        ? Math.min(wanted - pet.speed, ACCELERATION * delta)
        : Math.max(wanted - pet.speed, -BRAKING * delta);

    const step = Math.min(pet.speed * delta, Math.max(0, left));
    const ahead = {
      x: pet.x + Math.sin(pet.heading) * step,
      z: pet.z + Math.cos(pet.heading) * step,
    };
    // Rounding a corner never takes it into the furniture: then it goes straight at the point.
    if (floor.isFree(ahead) || !floor.isFree(pet)) moveBy(ahead.x - pet.x, ahead.z - pet.z);
    else moveBy(Math.sin(goal) * step, Math.cos(goal) * step);
    return left <= ARRIVED;
  };

  /** Steps out of the owner's way, to the side the owner is not heading for. */
  const makeRoom = (owner: PetOwner, delta: number, floor: PetFloor, moving: number | null) => {
    const near = distanceOf(owner, pet);
    // A hair's breadth too close is fine; else it would shuffle forever instead of sitting down.
    if (near >= PERSONAL_SPACE - 0.03) return;
    const away = near > 1e-3 ? Math.atan2(pet.x - owner.x, pet.z - owner.z) : owner.heading + 1.6;
    const tries = [away, away + 0.8, away - 0.8, away + 1.5, away - 1.5];
    if (moving !== null) {
      const side = turnBetween(moving, away) < 0 ? -1 : 1;
      tries.unshift(moving + side * 1.4);
    }
    const step = Math.min(PERSONAL_SPACE - near, 3 * delta);
    for (const angle of tries) {
      const point = { x: pet.x + Math.sin(angle) * step, z: pet.z + Math.cos(angle) * step };
      if (!floor.isFree(point)) continue;
      moveBy(point.x - pet.x, point.z - pet.z);
      if (mode === 'rest') {
        turnToward(angle, delta);
        faceTo = null;
        settled = false;
      }
      pet.rest = 0;
      pet.asleep = false;
      return;
    }
  };

  return {
    state: pet as Readonly<PetState>,

    /** Puts the pet next to its owner at once. */
    appear(owner: PetOwner, view: number, floor: PetFloor) {
      const side = {
        x: owner.x + Math.sin(view + Math.PI / 2),
        z: owner.z + Math.cos(view + Math.PI / 2),
      };
      const place = placeBeside(owner, owner, view, floor) ?? side;
      pet.x = place.x;
      pet.z = place.z;
      pet.speed = pet.rest = 0;
      pet.asleep = false;
      last = { ...owner };
      strolls = 0;
      settle(view, owner);
      pet.heading = faceTo ?? view;
    },

    /**
     * One frame. [view] is the horizontal angle from the room to the camera. With [calm] (reduced
     * motion) the pet is simply next to its owner, without walking there.
     */
    update(delta: number, owner: PetOwner, view: number, floor: PetFloor, calm = false) {
      if (!last) this.appear(owner, view, floor);
      const before = last!;
      const moved = distanceOf(before, owner);
      const heading = moved > 1e-4 ? Math.atan2(owner.x - before.x, owner.z - before.z) : null;
      last = { ...owner };
      pet.turning = 0;
      if (calm) {
        if (moved > 1e-4 || distanceOf(pet, owner) > TOO_FAR) this.appear(owner, view, floor);
        return;
      }

      const walking = moved > 1e-4 && moved < JUMP;
      if (walking) {
        if (walkedFor === 0 && mode !== 'follow') path = [{ x: before.x, z: before.z }];
        walkedFor += delta;
        stillFor = 0;
        // Remember the way the owner took; the last point is always where the owner is now.
        if (path.length < 2 || distanceOf(path[path.length - 2], owner) >= CRUMB)
          path.push({ x: owner.x, z: owner.z });
        else path[path.length - 1] = { x: owner.x, z: owner.z };
        if (mode !== 'follow') {
          faceTo = null;
          settled = false;
          strolls = 0;
          // Looks up first, then sets off once the owner is really leaving.
          if (walkedFor > temper.reaction * 0.5) pet.asleep = false;
          if (mode !== 'rest') mode = 'rest';
          if (walkedFor > temper.reaction && distanceOf(pet, owner) > temper.gap) {
            mode = 'follow';
            // Straight after the owner, not back to where the first footstep was.
            const way = floor.plan(pet, owner);
            if (way.length) path = way;
          }
        }
      } else {
        walkedFor = 0;
        stillFor += delta;
      }

      const start = { x: pet.x, z: pet.z };
      if (mode === 'follow' && !walking && stillFor > 0.08) {
        // The owner stopped: pick a place beside, still on the run.
        const place = placeBeside(owner, pet, view, floor);
        if (!place || !goTo(place, floor, 'approach')) settle(view, owner);
      } else if (
        mode === 'rest' &&
        !walking &&
        (searchIn -= delta) <= 0 &&
        (distanceOf(pet, owner) > TOO_FAR || (stillFor > 0.3 && !floor.isFree(pet)))
      ) {
        searchIn = 2;
        const place = placeBeside(owner, pet, view, floor);
        if (place) goTo(place, floor, 'approach');
      } else if (mode === 'rest' && !settled && stillFor > 0.3) settle(view, owner);

      if (mode === 'follow') walk(delta, floor, temper.gap, temper.speed);
      else if (mode === 'approach' || mode === 'stroll') {
        const fastest = mode === 'stroll' ? STROLL_SPEED : temper.speed;
        if (walk(delta, floor, 0, fastest) && pet.speed < 0.3) settle(view, owner);
      } else {
        // Slow to a stop, then turn to sit nicely.
        pet.speed = Math.max(0, pet.speed - BRAKING * delta);
        const coast = {
          x: pet.x + Math.sin(pet.heading) * pet.speed * delta,
          z: pet.z + Math.cos(pet.heading) * pet.speed * delta,
        };
        if (pet.speed > 0 && floor.isFree(coast)) moveBy(coast.x - pet.x, coast.z - pet.z);
        if (faceTo !== null && turnToward(faceTo, delta) < 0.02) faceTo = null;
        if (walking) {
          // Watches the owner go, unless it is busy getting out of the way.
          if (distanceOf(pet, owner) > PERSONAL_SPACE + 0.1)
            turnToward(Math.atan2(owner.x - pet.x, owner.z - pet.z), delta);
        } else if (!pet.asleep && pet.rest > nextStroll) {
          if (strolls >= STROLLS_BEFORE_NAP) pet.asleep = true;
          else {
            strolls += 1;
            nextStroll = pet.rest + 6;
            // A few steps to another free place close by, in plain sight.
            for (let attempt = 0; attempt < 8; attempt++) {
              const angle = random() * Math.PI * 2;
              const radius = 1.3 + random() * 1.1;
              const place = {
                x: owner.x + Math.sin(angle) * radius,
                z: owner.z + Math.cos(angle) * radius,
              };
              if (distanceOf(place, pet) < 0.8 || !floor.isFree(place)) continue;
              if (!floor.isStraight(pet, place)) continue;
              goTo(place, floor, 'stroll');
              break;
            }
          }
        }
      }
      makeRoom(owner, delta, floor, walking ? heading : null);
      // What it really got along, so the feet never run on the spot when the owner is in the way.
      const gone = distanceOf(start, pet);
      pet.travelled += gone;
      pet.rest = gone > 1e-4 || walking ? 0 : pet.rest + delta;
      const held = (mode === 'approach' || mode === 'stroll') && gone < pet.speed * delta * 0.5;
      stuckFor = held && pet.speed > 0.5 ? stuckFor + delta : 0;
      // No way through: here is fine too.
      if (stuckFor > 0.15) settle(view, owner);
    },
  };
}

export type PetFollower = ReturnType<typeof createFollower>;
