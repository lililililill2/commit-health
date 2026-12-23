import type { Avatar } from './avatar-options';

/** A character prop sold in the shop; its id is also the `head` value it unlocks. */
export interface CharacterItem {
  id: Exclude<Avatar['head'], 'none'>;
  name: string;
  price: number;
}

/**
 * The server charges its own prices and refuses to save props that were not bought
 * (apps/server/src/modules/shop/shop-catalog.ts); a test keeps ids and prices equal.
 */
export const CHARACTER_ITEMS: readonly CharacterItem[] = [
  { id: 'santa-hat', name: '산타 모자', price: 150 },
  { id: 'sprout', name: '새싹', price: 80 },
  { id: 'fried-egg', name: '계란후라이', price: 100 },
  { id: 'mini-crown', name: '미니 왕관', price: 300 },
  { id: 'sleep-mask', name: '수면 안대', price: 120 },
  { id: 'headset', name: '헤드셋', price: 180 },
  { id: 'coffee-cup', name: '커피컵', price: 120 },
];

export const characterItem = (id: string) => CHARACTER_ITEMS.find((item) => item.id === id);
