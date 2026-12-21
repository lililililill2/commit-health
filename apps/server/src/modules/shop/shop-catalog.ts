/**
 * Prices the server charges. The web shop lists the same ids with names and art
 * (apps/web/src/features/shop/model/shop-catalog.ts); keep the two in step.
 */
export const SHOP_CATALOG: Readonly<Record<string, { price: number; includes?: string[] }>> = {
  'round-glasses': { price: 120 },
  'star-pin': { price: 90 },
  'knit-beanie': { price: 150 },
  'check-scarf': { price: 140 },
  'wood-desk': { price: 300 },
  'desk-lamp': { price: 180 },
  monstera: { price: 120 },
  'round-rug': { price: 220 },
  'mint-stripe': { price: 200 },
  'cloud-sky': { price: 220 },
  'wood-panel': { price: 260 },
  'sunset-campus': { price: 250 },
  'starry-night': { price: 280 },
  'cherry-field': { price: 300 },
  'new-semester': {
    price: 700,
    includes: ['knit-beanie', 'wood-desk', 'desk-lamp', 'mint-stripe'],
  },
  'all-nighter': { price: 480, includes: ['round-glasses', 'desk-lamp', 'starry-night'] },
};

/** Coins for each of the six daily records saved on a day. */
export const COINS_PER_RECORD = 10;
/** Extra coins on a day that reaches the user's own daily record goal. */
export const GOAL_BONUS = 20;

/** Coins a day of records earns: each record, plus the bonus once the goal is met. */
export const coinsForDay = (records: number, target: number) =>
  records * COINS_PER_RECORD + (records >= target ? GOAL_BONUS : 0);

/** Everything the purchases give, packages opened into their contents. */
export function ownedItems(purchased: Iterable<string>) {
  const owned = new Set<string>();
  for (const id of purchased) {
    owned.add(id);
    for (const content of SHOP_CATALOG[id]?.includes ?? []) owned.add(content);
  }
  return owned;
}
