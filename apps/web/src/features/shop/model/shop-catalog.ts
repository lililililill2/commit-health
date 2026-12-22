export type ShopTab = 'cosmetic' | 'furniture' | 'wallpaper' | 'background' | 'package';

/** Parts of the preview that can be shown clearly or faded out. */
export type PreviewLayer = 'character' | 'furniture' | 'walls' | 'background';

export const SHOP_TABS: readonly { id: ShopTab; label: string }[] = [
  { id: 'cosmetic', label: '치장템' },
  { id: 'furniture', label: '가구' },
  { id: 'wallpaper', label: '벽지' },
  { id: 'background', label: '배경' },
  { id: 'package', label: '패키지' },
];

export const PREVIEW_LAYER_LABELS: Record<PreviewLayer, string> = {
  character: '캐릭터',
  furniture: '가구',
  walls: '벽지',
  background: '배경',
};

const TAB_LAYER: Record<Exclude<ShopTab, 'package'>, PreviewLayer> = {
  cosmetic: 'character',
  furniture: 'furniture',
  wallpaper: 'walls',
  background: 'background',
};

const ALL_LAYERS: readonly PreviewLayer[] = ['character', 'furniture', 'walls', 'background'];

export interface ShopItem {
  id: string;
  tab: ShopTab;
  name: string;
  price: number;
  /** Package contents, as ids of the other items. */
  includes?: readonly string[];
}

/**
 * The goods on sale. The server charges its own prices
 * (apps/server/src/modules/shop/shop-catalog.ts); keep ids, prices and package contents the same.
 * There is no item art yet, so the preview shows which part an item changes.
 */
export const SHOP_ITEMS: readonly ShopItem[] = [
  { id: 'round-glasses', tab: 'cosmetic', name: '동그란 안경', price: 120 },
  { id: 'star-pin', tab: 'cosmetic', name: '별 머리핀', price: 90 },
  { id: 'knit-beanie', tab: 'cosmetic', name: '니트 비니', price: 150 },
  { id: 'check-scarf', tab: 'cosmetic', name: '체크 목도리', price: 140 },
  { id: 'wood-desk', tab: 'furniture', name: '원목 책상', price: 300 },
  { id: 'desk-lamp', tab: 'furniture', name: '스탠드 조명', price: 180 },
  { id: 'monstera', tab: 'furniture', name: '몬스테라 화분', price: 120 },
  { id: 'round-rug', tab: 'furniture', name: '동그란 러그', price: 220 },
  { id: 'mint-stripe', tab: 'wallpaper', name: '민트 스트라이프', price: 200 },
  { id: 'cloud-sky', tab: 'wallpaper', name: '구름 하늘 벽지', price: 220 },
  { id: 'wood-panel', tab: 'wallpaper', name: '원목 패널', price: 260 },
  { id: 'sunset-campus', tab: 'background', name: '노을 진 캠퍼스', price: 250 },
  { id: 'starry-night', tab: 'background', name: '별 헤는 밤', price: 280 },
  { id: 'cherry-field', tab: 'background', name: '벚꽃 운동장', price: 300 },
  {
    id: 'new-semester',
    tab: 'package',
    name: '새 학기 패키지',
    price: 700,
    includes: ['knit-beanie', 'wood-desk', 'desk-lamp', 'mint-stripe'],
  },
  {
    id: 'all-nighter',
    tab: 'package',
    name: '밤샘 공부 패키지',
    price: 480,
    includes: ['round-glasses', 'desk-lamp', 'starry-night'],
  },
];

export const itemsOf = (tab: ShopTab) => SHOP_ITEMS.filter((item) => item.tab === tab);

export const packageContents = (item: ShopItem) =>
  (item.includes ?? []).flatMap((id) => SHOP_ITEMS.find((other) => other.id === id) ?? []);

/** What a package's contents would cost one by one. */
export const separatePrice = (item: ShopItem) =>
  packageContents(item).reduce((sum, content) => sum + content.price, 0);

/** Layers the preview keeps clear for this tab and item; the rest are faded. */
export function previewLayers(tab: ShopTab, item?: ShopItem): PreviewLayer[] {
  if (tab !== 'package') return [TAB_LAYER[tab]];
  const contents = item ? packageContents(item) : [];
  if (!contents.length) return [...ALL_LAYERS];
  const layers = new Set(contents.flatMap((content) => previewLayers(content.tab, content)));
  return ALL_LAYERS.filter((layer) => layers.has(layer));
}
