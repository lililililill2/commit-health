export const ROOM_MODEL_URL = '/models/room/commit-health-room.glb';

/** Keys stored in the room GLB (`record_*` groups, `extras.key`). */
export type RoomItemKey =
  'sleep' | 'caffeine' | 'condition' | 'meal' | 'stretch' | 'meditate' | 'steps';

export type RoomItemStatus = 'todo' | 'done' | 'unknown';

export const ROOM_ITEMS: Record<RoomItemKey, { title: string; object: string }> = {
  sleep: { title: '수면', object: '침대' },
  caffeine: { title: '카페인', object: '커피머신' },
  condition: { title: '컨디션', object: '거울' },
  meal: { title: '식사', object: '식탁' },
  stretch: { title: '스트레칭', object: '요가매트' },
  meditate: { title: '명상', object: '방석' },
  steps: { title: '걸음 수', object: '운동화' },
};

export const isRoomItemKey = (value: unknown): value is RoomItemKey =>
  typeof value === 'string' && value in ROOM_ITEMS;

/** Camera looks at the room centre from a fixed height; only the horizontal angle turns. */
export const ROOM_CAMERA = {
  fov: 26,
  target: [0, 1.1, 0] as const,
  direction: [20, 19, 20] as const,
};

/** Distance that keeps the whole room in view for the current aspect ratio. */
export function roomCameraDistance(aspect: number, fov = ROOM_CAMERA.fov) {
  const viewHeight = Math.max(17.5, 16.5 / aspect);
  return viewHeight / 2 / Math.tan((fov * Math.PI) / 360);
}

/** Wall opacity target: walls facing the camera fade out so the room stays visible. */
export function wallOpacity(normal: { x: number; z: number }, view: { x: number; z: number }) {
  return normal.x * view.x + normal.z * view.z > 0.2 ? 0 : 1;
}
