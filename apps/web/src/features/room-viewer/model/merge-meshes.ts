import {
  Matrix4,
  Mesh,
  type BufferGeometry,
  type Material,
  type MeshStandardMaterial,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const isOwner = (node: Object3D) =>
  node.name.startsWith('wall_') || node.name.startsWith('record_');

/** The wall or record object a mesh belongs to (it fades or is clicked as one), else the room. */
const ownerOf = (object: Object3D, room: Object3D) => {
  for (let node: Object3D | null = object.parent; node && node !== room; node = node.parent)
    if (isOwner(node)) return node;
  return room;
};

/** What the room marks on a mesh: how it fades, and which shop design can replace it. */
interface MeshTags {
  layer?: string;
  slot?: string;
}

const materialKey = (material: MeshStandardMaterial, geometry: BufferGeometry) =>
  [
    // Wall parts a shop design repaints stay apart even while they share a colour.
    material.userData?.part,
    material.color?.getHexString(),
    material.emissive?.getHexString(),
    material.emissiveIntensity,
    material.roughness,
    material.metalness,
    material.map?.uuid,
    material.transparent,
    material.opacity,
    material.side,
    Object.keys(geometry.attributes).sort().join(','),
  ].join('|');

/**
 * Merges meshes that share a material within each wall, each record object and the rest of
 * the room: about 120 draw calls become a few dozen, so each frame and the shadow map draw
 * far less. Clicks still work per wall or record object.
 */
export function mergeMeshes(room: Object3D) {
  if (room.userData.merged) return;
  room.userData.merged = true;
  room.updateMatrixWorld(true);
  const groups = new Map<
    string,
    { owner: Object3D; tags: MeshTags; material: Material; meshes: Mesh[] }
  >();
  room.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const owner = ownerOf(mesh, room);
    // Layers (furniture, floor) fade apart and slots are swapped apart, so neither is mixed.
    const { layer, slot } = mesh.userData as MeshTags;
    const key = `${owner.uuid}|${layer ?? ''}|${slot ?? ''}|${materialKey(mesh.material as MeshStandardMaterial, mesh.geometry)}`;
    const group = groups.get(key) ?? {
      owner,
      tags: { ...(layer && { layer }), ...(slot && { slot }) },
      material: mesh.material,
      meshes: [],
    };
    group.meshes.push(mesh);
    groups.set(key, group);
  });
  for (const { owner, tags, material, meshes } of groups.values()) {
    if (meshes.length < 2) continue;
    const toOwner = new Matrix4().copy(owner.matrixWorld).invert();
    const indexed = meshes.every((mesh) => mesh.geometry.index);
    const geometries = meshes.map((mesh) => {
      // Always a copy: toNonIndexed() returns the shared geometry itself when it has no index.
      const geometry =
        indexed || !mesh.geometry.index ? mesh.geometry.clone() : mesh.geometry.toNonIndexed();
      return geometry.applyMatrix4(new Matrix4().multiplyMatrices(toOwner, mesh.matrixWorld));
    });
    const merged = mergeGeometries(geometries);
    for (const geometry of geometries) geometry.dispose();
    if (!merged) continue;
    for (const mesh of meshes) {
      // A merged mesh can carry other furniture parts (the desk chair's seat hangs under its
      // base); keep them in the room instead of dropping them with the mesh.
      for (const child of [...mesh.children]) mesh.parent?.attach(child);
      mesh.removeFromParent();
    }
    const combined = new Mesh(merged, material);
    Object.assign(combined.userData, tags);
    owner.add(combined);
  }
}
