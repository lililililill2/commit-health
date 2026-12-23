import type { Avatar } from './avatar-options';

/** A character prop sold in the shop; its id is also the `prop` value it unlocks. */
export interface CharacterItem {
  id: Exclude<Avatar['prop'], 'none'>;
  name: string;
  price: number;
}

/**
 * The server charges its own prices and refuses to save props that were not bought
 * (apps/server/src/modules/shop/shop-catalog.ts); a test keeps ids and prices equal.
 */
export const CHARACTER_ITEMS: readonly CharacterItem[] = [
  { id: 'santa-hat', name: '산타 모자', price: 150 },
];

export const characterItem = (id: string) => CHARACTER_ITEMS.find((item) => item.id === id);
