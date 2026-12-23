import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
} from 'three';

import type { RoomDesign, WallPattern } from '@/entities/room-design';

const TILE = 128;
/** Pattern tiles across and up one wall, so a tile stays square on its 10.5 × 4.2 face. */
const WALL_TILES = [10, 4] as const;

function drawPattern(context: CanvasRenderingContext2D, { kind, base, ink }: WallPattern) {
  context.fillStyle = base;
  context.fillRect(0, 0, TILE, TILE);
  context.fillStyle = ink;
  const half = TILE / 2;
  if (kind === 'stripes') {
    context.fillRect(0, 0, TILE * 0.3, TILE);
    context.fillRect(TILE * 0.42, 0, TILE * 0.08, TILE);
  } else if (kind === 'gingham') {
    context.globalAlpha = 0.55;
    context.fillRect(0, 0, half, TILE);
    context.fillRect(0, 0, TILE, half);
    context.globalAlpha = 1;
  } else {
    // Two shapes a tile, staggered like printed wallpaper.
    for (const [x, y, size] of [
      [half / 2, half / 2, 15],
      [half * 1.5, half * 1.5, kind === 'stars' ? 8 : 15],
    ]) {
      context.beginPath();
      if (kind === 'hearts') {
        context.moveTo(x, y + size);
        context.bezierCurveTo(
          x - size * 2,
          y - size * 0.3,
          x - size * 0.8,
          y - size * 1.5,
          x,
          y - size * 0.4,
        );
        context.bezierCurveTo(
          x + size * 0.8,
          y - size * 1.5,
          x + size * 2,
          y - size * 0.3,
          x,
          y + size,
        );
      } else
        for (let point = 0; point < 10; point++) {
          const radius = point % 2 ? size * 0.45 : size;
          const angle = (point * Math.PI) / 5 - Math.PI / 2;
          context.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
        }
      context.fill();
    }
  }
}

function wallTexture(pattern: WallPattern) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TILE;
  const context = canvas.getContext('2d');
  if (!context) return null;
  drawPattern(context, pattern);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(...WALL_TILES);
  texture.anisotropy = 4;
  return texture;
}

/**
 * Repaints the parts a design changes and puts every other part back to its own look, since the
 * loaded room is shared between my room and a friend's. Returns the wallpaper to dispose later.
 */
export function paintRoom(room: Object3D, design: RoomDesign): Texture | null {
  const wallpaper = design.wall ? wallTexture(design.wall) : null;
  room.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const material = mesh.material as MeshStandardMaterial;
    const part = material.userData.part as string | undefined;
    if (!part) return;
    material.userData.ownColor ??= material.color.getHex();
    if (part === 'wall.paper') {
      if (Boolean(material.map) !== Boolean(wallpaper)) material.needsUpdate = true;
      material.map = wallpaper;
      material.color.set(wallpaper ? 0xffffff : (material.userData.ownColor as number));
    } else material.color.set(design.paint[part] ?? (material.userData.ownColor as number));
  });
  return wallpaper;
}
