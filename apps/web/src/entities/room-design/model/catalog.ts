/** Parts of the room a design can change; each wears one design at a time. */
export type RoomSlot = 'wall' | 'sky' | 'bed' | 'desk' | 'table' | 'coffee' | 'rug';

export interface WallPattern {
  kind: 'hearts' | 'stars' | 'gingham' | 'stripes';
  base: string;
  ink: string;
}

/** Everything the room needs to draw the designs it wears. */
export interface RoomDesign {
  /** Colours by the part names stored in the room GLB (`extras.part`, e.g. `bed.cover`). */
  paint: Readonly<Record<string, string>>;
  wall?: WallPattern;
  /** Picture behind the room. */
  sky?: string;
}

export interface DesignItem {
  id: string;
  /** Missing on a set, which changes every part. */
  slot?: RoomSlot;
  name: string;
  price: number;
  /** A set's designs, as ids. */
  includes?: readonly string[];
}

export const ROOM_SLOTS: readonly { id: RoomSlot; label: string; price: number }[] = [
  { id: 'wall', label: '벽지·바닥', price: 130 },
  { id: 'sky', label: '배경', price: 130 },
  { id: 'bed', label: '침대', price: 130 },
  { id: 'desk', label: '책상', price: 110 },
  { id: 'table', label: '식탁', price: 110 },
  { id: 'coffee', label: '커피 자리', price: 100 },
  { id: 'rug', label: '러그·매트', price: 90 },
];
const SET_PRICE = 640;

interface Theme {
  id: string;
  name: string;
  names: Record<RoomSlot, string>;
  wall: WallPattern;
  paint: Record<string, string>;
}

/**
 * One theme redesigns every part of the room. The server charges its own prices
 * (apps/server/src/modules/shop/shop-catalog.ts); keep themes, parts and prices the same. After
 * changing colours, the pictures in public/shop have to be taken again.
 */
export const ROOM_THEMES: readonly Theme[] = [
  {
    id: 'berry',
    name: '딸기우유 세트',
    names: {
      wall: '하트 벽지',
      sky: '솜사탕 하늘',
      bed: '딸기우유 침대',
      desk: '베리 책상',
      table: '딸기케이크 식탁',
      coffee: '핑크 카페바',
      rug: '딸기잼 러그',
    },
    wall: { kind: 'hearts', base: '#ffd3dc', ink: '#f58ea4' },
    paint: {
      'wall.base': '#ffffff',
      'wall.floor': '#ffe3e2',
      'bed.wood': '#fff4f2',
      'bed.cover': '#f58fa6',
      'bed.sheet': '#fff7f5',
      'desk.wood': '#ffd9dc',
      'desk.seat': '#e8627f',
      'table.wood': '#fff0ea',
      'table.seat': '#f27a93',
      'table.plate': '#ffc9d3',
      'coffee.body': '#ffc2cd',
      'coffee.door': '#fff3f1',
      'coffee.machine': '#d9536f',
      'rug.base': '#ffd3da',
      'rug.edge': '#ec6f8a',
      'rug.mat': '#f49bb0',
      'rug.cushion': '#dc5a77',
    },
  },
  {
    id: 'night',
    name: '별밤 세트',
    names: {
      wall: '별자리 벽지',
      sky: '별이 쏟아지는 밤',
      bed: '별빛 침대',
      desk: '달빛 책상',
      table: '은하수 식탁',
      coffee: '심야 카페바',
      rug: '오로라 러그',
    },
    wall: { kind: 'stars', base: '#4a5490', ink: '#ffe29a' },
    paint: {
      'wall.base': '#2f3768',
      'wall.floor': '#a9a6d6',
      'bed.wood': '#3d4680',
      'bed.cover': '#6a5fc1',
      'bed.sheet': '#e6e6ff',
      'desk.wood': '#59639f',
      'desk.seat': '#f2c14e',
      'table.wood': '#4b558f',
      'table.seat': '#8f7fe0',
      'table.plate': '#c9c4f5',
      'coffee.body': '#3b4377',
      'coffee.door': '#f2c14e',
      'coffee.machine': '#7a6bd0',
      'rug.base': '#6fc7c4',
      'rug.edge': '#7a6bd0',
      'rug.mat': '#4fb3bf',
      'rug.cushion': '#f2c14e',
    },
  },
  {
    id: 'forest',
    name: '말차숲 세트',
    names: {
      wall: '말차 체크 벽지',
      sky: '안개 낀 숲',
      bed: '말차라떼 침대',
      desk: '숲속 책상',
      table: '피크닉 식탁',
      coffee: '새싹 카페바',
      rug: '이끼 러그',
    },
    wall: { kind: 'gingham', base: '#ecebd3', ink: '#a9c48c' },
    paint: {
      'wall.base': '#8a6a4a',
      'wall.floor': '#e9d3b0',
      'bed.wood': '#8a6242',
      'bed.cover': '#7fa35f',
      'bed.sheet': '#f7f3df',
      'desk.wood': '#94694a',
      'desk.seat': '#5f8a4c',
      'table.wood': '#a87850',
      'table.seat': '#d9694f',
      'table.plate': '#f3e9c9',
      'coffee.body': '#8fae72',
      'coffee.door': '#f4eed6',
      'coffee.machine': '#4c6b3c',
      'rug.base': '#a9c48a',
      'rug.edge': '#6b8f52',
      'rug.mat': '#7a9f5e',
      'rug.cushion': '#c98a4b',
    },
  },
  {
    id: 'retro',
    name: '레트로 세트',
    names: {
      wall: '70년대 줄무늬 벽지',
      sky: '레트로 노을',
      bed: '오렌지소다 침대',
      desk: '빈티지 책상',
      table: '다이너 식탁',
      coffee: '체리콕 카페바',
      rug: '선셋 러그',
    },
    wall: { kind: 'stripes', base: '#fbe6c0', ink: '#f0a35e' },
    paint: {
      'wall.base': '#7c3f2c',
      'wall.floor': '#e6b98c',
      'bed.wood': '#7c4a30',
      'bed.cover': '#ee7a35',
      'bed.sheet': '#fff1d6',
      'desk.wood': '#a65a35',
      'desk.seat': '#2f9c95',
      'table.wood': '#fbe9cb',
      'table.seat': '#d23f3a',
      'table.plate': '#4fb3ab',
      'coffee.body': '#c93a3a',
      'coffee.door': '#fbe9cb',
      'coffee.machine': '#2f9c95',
      'rug.base': '#f6c04d',
      'rug.edge': '#d9532f',
      'rug.mat': '#2f9c95',
      'rug.cushion': '#ee7a35',
    },
  },
];

/** Whole sets first, then one design per part and theme. */
export const DESIGN_ITEMS: readonly DesignItem[] = [
  ...ROOM_THEMES.map((theme) => ({
    id: `${theme.id}-set`,
    name: theme.name,
    price: SET_PRICE,
    includes: ROOM_SLOTS.map((slot) => `${theme.id}-${slot.id}`),
  })),
  ...ROOM_SLOTS.flatMap((slot) =>
    ROOM_THEMES.map((theme) => ({
      id: `${theme.id}-${slot.id}`,
      slot: slot.id,
      name: theme.names[slot.id],
      price: slot.price,
    })),
  ),
];

const BY_ID = new Map(DESIGN_ITEMS.map((item) => [item.id, item]));
export const designItem = (id: string) => BY_ID.get(id);

const skyOf = (theme: string) => `/backgrounds/${theme}.svg`;

/** Picture of an item for the shop's cards. */
export function thumbnailOf(item: DesignItem) {
  return item.slot === 'sky' ? skyOf(item.id.split('-')[0]) : `/shop/${item.id}.webp`;
}

/** The look of a room wearing these items; a later one replaces an earlier one on its part. */
export function roomDesignOf(ids: readonly string[]): RoomDesign {
  const worn = new Map<RoomSlot, Theme>();
  for (const id of ids)
    for (const single of designItem(id)?.includes ?? [id]) {
      const slot = designItem(single)?.slot;
      const theme = ROOM_THEMES.find((entry) => single.startsWith(`${entry.id}-`));
      if (slot && theme) worn.set(slot, theme);
    }
  const paint: Record<string, string> = {};
  for (const [slot, theme] of worn)
    for (const [part, color] of Object.entries(theme.paint))
      if (part.startsWith(`${slot}.`)) paint[part] = color;
  const sky = worn.get('sky');
  return { paint, wall: worn.get('wall')?.wall, sky: sky && skyOf(sky.id) };
}
