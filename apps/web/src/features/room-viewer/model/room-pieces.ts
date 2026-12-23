import { Box3, Vector3, type Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import { designModel, roomDesignOf, type RoomDesign, type RoomSlot } from '@/entities/room-design';

import { buildPet } from './pet-model';

/** Loaded 3D models of the designs a room wears, already placed in room coordinates. */
export type RoomPieces = Partial<Record<RoomSlot, Object3D>>;

const loading = new Map<string, Promise<Object3D>>();

/** Loads a design's model once per page. */
function loadPiece(id: string) {
  let piece = loading.get(id);
  if (!piece) {
    // Pets are built in code, so they can move.
    const pet = buildPet(id);
    piece = pet
      ? Promise.resolve(pet)
      : new GLTFLoader().loadAsync(designModel(id)).then(({ scene }) => {
          // The exporter wraps the design in one group that also holds its settings (`extras`).
          const root = scene.children[0];
          root.removeFromParent();
          root.traverse((object) => {
            object.castShadow = object.receiveShadow = true;
          });
          return root;
        });
    loading.set(id, piece);
    // A failed download is tried again the next time the design is put on.
    piece.catch(() => loading.delete(id));
  }
  return piece;
}

/** Models for a design; a part whose model does not load keeps the room's own look. */
export async function loadPieces(design: RoomDesign): Promise<RoomPieces> {
  const loaded = await Promise.all(
    Object.entries(design).map(
      async ([slot, id]) => [slot, await loadPiece(id).catch(() => undefined)] as const,
    ),
  );
  return Object.fromEntries(loaded.filter(([, piece]) => piece));
}

/** Fetches an item's models ahead of time, before it is tried on. */
export const preloadDesign = (id: string) => void loadPieces(roomDesignOf([id]));

/**
 * Boxes around each triangle of a model, in world space. A design merges things that stand far
 * apart (two plants in opposite corners) into one mesh, so one box around it would be too big.
 */
export function triangleBoxes(root: Object3D): Box3[] {
  const boxes: Box3[] = [];
  const corner = new Vector3();
  root.updateWorldMatrix(true, true);
  root.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const { index } = mesh.geometry;
    const { position } = mesh.geometry.attributes;
    const count = index ? index.count : position.count;
    for (let start = 0; start + 2 < count; start += 3) {
      const box = new Box3();
      for (let i = start; i < start + 3; i++)
        box.expandByPoint(
          corner
            .fromBufferAttribute(position, index ? index.getX(i) : i)
            .applyMatrix4(mesh.matrixWorld),
        );
      boxes.push(box);
    }
  });
  return boxes;
}
