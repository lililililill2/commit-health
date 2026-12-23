/** Parts of the room a design can change; each wears one design at a time. */
export const ROOM_SLOTS = [
  { id: 'world', label: '바깥 세상', price: 200 },
  { id: 'wall', label: '벽', price: 130 },
  { id: 'floor', label: '바닥', price: 100 },
  { id: 'bed', label: '침대', price: 150 },
  { id: 'desk', label: '책상', price: 130 },
  { id: 'shelf', label: '수납장', price: 110 },
  { id: 'table', label: '식탁', price: 120 },
  { id: 'coffee', label: '커피 자리', price: 120 },
  { id: 'living', label: '거실', price: 120 },
  { id: 'rug', label: '러그', price: 80 },
  { id: 'plant', label: '화분·소품', price: 70 },
  { id: 'pet', label: '함께 사는 친구', price: 500 },
] as const;
export type RoomSlot = (typeof ROOM_SLOTS)[number]['id'];

export interface DesignItem {
  id: string;
  /** Missing on a set, which changes several parts. */
  slot?: RoomSlot;
  name: string;
  price: number;
  /** A set's designs, as ids. */
  includes?: readonly string[];
}

/** What the room wears: a design id for each part that is not the room's own. */
export type RoomDesign = Readonly<Partial<Record<RoomSlot, string>>>;

/**
 * Every design is a 3D model in public/models/shop named by its id, except pets, which are built in
 * code so they can move (features/room-viewer/model/pet-model.ts). The server charges its own
 * prices (apps/server/src/modules/shop/shop-catalog.ts); a test keeps ids, sets and prices equal.
 */
const NAMES: Record<RoomSlot, Record<string, string>> = {
  world: {
    camp: '숲속 캠핑장',
    cherry: '벚꽃 공원',
    autumn: '단풍 숲',
    snow: '눈 내리는 마을',
    beach: '야자수 섬',
    city: '도시 한복판',
    mars: '화성 기지',
    pumpkin: '호박 마을',
    space: '우주 한가운데',
    cloud: '구름 위 하늘섬',
    desert: '사막 오아시스',
    farm: '시골 농장',
  },
  wall: {
    log: '통나무 벽',
    birch: '자작나무 벽',
    brick: '빨간 벽돌 벽',
    whitebrick: '하얀 벽돌 벽',
    castle: '돌성 벽',
    crypt: '보랏빛 돌벽',
    cream: '크림 줄무늬 벽',
    pink: '핑크 줄무늬 벽',
    green: '초록 서재 벽',
    ship: '해적선 나무 벽',
    sea: '하늘색 판자 벽',
    diner: '타일 다이너 벽',
    panel: '우주선 벽',
    heart: '하트 벽',
    star: '별자리 벽',
    cloud: '구름 벽',
    honey: '벌집 벽',
  },
  floor: {
    walnut: '호두나무 마루',
    white: '화이트 마루',
    pink: '핑크 마루',
    dark: '보라 마루',
    herring: '헤링본 마루',
    checker: '빨간 체크 타일',
    mint: '민트 체크 타일',
    stone: '돌바닥',
    metal: '우주선 바닥',
    grass: '잔디 바닥',
    sand: '모래사장 바닥',
    tatami: '다다미 바닥',
  },
  bed: {
    cozy: '포근한 원목 침대',
    princess: '공주님 더블침대',
    bunk: '이층 침대',
    tent: '캠핑 텐트',
    boat: '나룻배 침대',
    sled: '산타 썰매 침대',
    coffin: '드라큘라의 관',
    capsule: '우주 캡슐',
  },
  desk: {
    study: '원목 서재 책상',
    gaming: '게이밍 책상',
    white: '핑크 책상',
    cockpit: '관제실 책상',
    retro: '브라운관 책상',
    treasure: '보물상자 책상',
  },
  shelf: {
    wood: '원목 서랍장',
    books: '책장',
    tv: 'TV장',
    treasure: '보물 더미',
    presents: '선물 더미',
    crypt: '촛불 제단',
    science: '탐사선 보관함',
  },
  table: {
    round: '원형 식탁',
    burger: '햄버거 식탁',
    mint: '민트 식탁',
    low: '전골 좌식 상',
    picnic: '피크닉 테이블',
    campfire: '모닥불 냄비',
  },
  coffee: {
    fridge: '냉장고 카페',
    stove: '빨간 주방',
    bar: '홈바',
    barrel: '나무통 카페',
    diner: '다이너 카운터',
  },
  living: {
    sofa: '노란 소파',
    reading: '독서 의자',
    music: '음악 감상실',
    bath: '욕조',
    xmas: '크리스마스트리',
    train: '장난감 기차',
    snowman: '눈사람',
    pumpkin: '잭오랜턴',
    rocket: '우주선 착륙장',
  },
  rug: {
    ocean: '파란 줄무늬 러그',
    sunny: '노란 줄무늬 러그',
    rose: '분홍 줄무늬 러그',
    lime: '연두 줄무늬 러그',
    violet: '보라 줄무늬 러그',
    red: '빨간 러그',
    sand: '모래 러그',
    grass: '풀밭 러그',
  },
  plant: {
    cactus: '선인장 화분',
    desert: '사막 선인장',
    palm: '야자수',
    xmas: '트리와 지팡이 사탕',
    mushroom: '커다란 버섯',
    lantern: '랜턴',
    flower: '커다란 꽃',
  },
  pet: {
    cat: '치즈 고양이',
    dog: '갈색 강아지',
    rabbit: '하얀 토끼',
    duck: '아기 오리',
    penguin: '아기 펭귄',
  },
};

/** Themed sets; many designs are sold only on their own. */
const SETS: readonly (Omit<DesignItem, 'slot'> & { includes: readonly string[] })[] = [
  {
    id: 'cozy-set',
    name: '포근한 가을 집',
    price: 900,
    includes: [
      'world-autumn',
      'wall-green',
      'floor-herring',
      'bed-cozy',
      'desk-study',
      'shelf-wood',
      'table-round',
      'living-sofa',
      'rug-sunny',
    ],
  },
  {
    id: 'camp-set',
    name: '숲속 캠핑',
    price: 780,
    includes: [
      'world-camp',
      'wall-log',
      'floor-grass',
      'bed-tent',
      'table-campfire',
      'coffee-barrel',
      'rug-grass',
      'plant-mushroom',
    ],
  },
  {
    id: 'snow-set',
    name: '겨울 오두막',
    price: 760,
    includes: [
      'world-snow',
      'wall-birch',
      'floor-walnut',
      'bed-sled',
      'shelf-presents',
      'living-train',
      'rug-red',
      'plant-xmas',
    ],
  },
  {
    id: 'pirate-set',
    name: '해적의 섬',
    price: 830,
    includes: [
      'world-beach',
      'wall-ship',
      'floor-sand',
      'bed-boat',
      'desk-treasure',
      'shelf-treasure',
      'coffee-barrel',
      'rug-sand',
      'plant-palm',
    ],
  },
  {
    id: 'mars-set',
    name: '화성 탐사대',
    price: 750,
    includes: [
      'world-mars',
      'wall-panel',
      'floor-metal',
      'bed-capsule',
      'desk-cockpit',
      'shelf-science',
      'living-rocket',
    ],
  },
  {
    id: 'pumpkin-set',
    name: '호박 유령의 집',
    price: 700,
    includes: [
      'world-pumpkin',
      'wall-crypt',
      'floor-dark',
      'bed-coffin',
      'shelf-crypt',
      'living-pumpkin',
      'plant-lantern',
    ],
  },
  {
    id: 'diner-set',
    name: '레트로 다이너',
    price: 730,
    includes: [
      'world-city',
      'wall-diner',
      'floor-checker',
      'desk-retro',
      'shelf-tv',
      'table-burger',
      'coffee-diner',
    ],
  },
  {
    id: 'cherry-set',
    name: '벚꽃 공주님 방',
    price: 690,
    includes: [
      'world-cherry',
      'wall-pink',
      'floor-pink',
      'bed-princess',
      'desk-white',
      'rug-rose',
      'plant-flower',
    ],
  },
];

/** Whole sets first, then every design by the part it changes. */
export const DESIGN_ITEMS: readonly DesignItem[] = [
  ...SETS,
  ...ROOM_SLOTS.flatMap((slot) =>
    Object.entries(NAMES[slot.id]).map(([key, name]) => ({
      id: `${slot.id}-${key}`,
      slot: slot.id,
      name,
      price: slot.price,
    })),
  ),
];

const BY_ID = new Map(DESIGN_ITEMS.map((item) => [item.id, item]));
export const designItem = (id: string) => BY_ID.get(id);

/** 3D model of a design (sets have none of their own). */
export const designModel = (id: string) => `/models/shop/${id}.glb`;

/** Picture of an item for the shop's cards. */
export const thumbnailOf = (item: DesignItem) => `/shop/${item.id}.webp`;

/** The designs a room wears after an item is put on or taken off. Matches the server's equip. */
export function changeDesigns(equipped: readonly string[], id: string, on: boolean): string[] {
  if (on) return Object.values(roomDesignOf([...equipped, id]));
  const gives = designItem(id)?.includes ?? [id];
  return equipped.filter((worn) => !gives.includes(worn));
}

/** The look of a room wearing these items; a later one replaces an earlier one on its part. */
export function roomDesignOf(ids: readonly string[]): RoomDesign {
  const worn: Partial<Record<RoomSlot, string>> = {};
  for (const id of ids)
    for (const single of designItem(id)?.includes ?? [id]) {
      const slot = designItem(single)?.slot;
      if (slot) worn[slot] = single;
    }
  return worn;
}
