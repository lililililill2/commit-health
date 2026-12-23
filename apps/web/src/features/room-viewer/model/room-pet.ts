import { Vector3, type Object3D } from 'three';

import { createFollower, turnBetween, type PetFloor } from './pet-follow';
import { PET_SCALE, createPetBody, petTemper } from './pet-model';

/** Seconds the pet takes to pop up when it moves in. */
const ENTRANCE = 0.45;
/** Height of the pet's eyes, for looking up at its owner's face. */
const EYE_HEIGHT = 0.7;

/** A pet living in the room: it walks after the character and is posed to match. */
export function createRoomPet(object: Object3D) {
  const follower = createFollower(petTemper(object.userData.pet as string));
  const body = createPetBody(object);
  const face = new Vector3();
  let age = 0;
  // Out of sight until the character is there to stand next to.
  object.visible = false;

  return {
    /**
     * One frame; true while the pet moves, so its shadow is redrawn. [view] is the horizontal
     * angle from the room to the camera, [head] the owner's head.
     */
    frame(
      owner: Object3D | null,
      head: Object3D | null,
      view: number,
      floor: PetFloor,
      delta: number,
      calm: boolean,
    ) {
      if (!owner) return false;
      const at = { x: owner.position.x, z: owner.position.z, heading: owner.rotation.y };
      if (!object.visible) {
        follower.appear(at, view, floor);
        object.visible = true;
      }
      follower.update(delta, at, view, floor, calm);
      const { state } = follower;
      object.position.set(state.x, 0, state.z);
      object.rotation.y = state.heading;

      age = calm ? ENTRANCE : Math.min(ENTRANCE, age + delta);
      const grown = age / ENTRANCE;
      // Overshoots a little before settling at full size.
      const size = 1 + 2.2 * (grown - 1) ** 3 + 1.2 * (grown - 1) ** 2;
      object.scale.setScalar(PET_SCALE * Math.max(0.01, size));

      if (head) head.getWorldPosition(face);
      else face.copy(owner.position);
      const away = Math.hypot(face.x - state.x, face.z - state.z);
      const look = {
        yaw: turnBetween(state.heading, Math.atan2(face.x - state.x, face.z - state.z)),
        pitch: Math.atan2(face.y - EYE_HEIGHT, Math.max(away, 0.1)),
      };
      body.pose(state, look, delta, calm);
      return state.rest === 0 || age < ENTRANCE;
    },
  };
}

export type RoomPet = ReturnType<typeof createRoomPet>;
