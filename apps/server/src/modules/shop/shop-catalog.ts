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
/** Goal bonus per record of the user's own daily goal, so a harder goal pays more. */
export const GOAL_BONUS_PER_TARGET = 5;
/** Steps a day must reach, and the coins each step adds on top of the one before. */
export const STEP_TIERS = [
  { steps: 3_000, coins: 5 },
  { steps: 6_000, coins: 10 },
  { steps: 10_000, coins: 15 },
] as const;
/** Coins the system gives a friend for each reminder; the sender loses nothing. */
export const GIFT_COINS = 10;
/** Coins for hearing the room character's look back to the end, once a day. */
export const RETROSPECTIVE_COINS = 10;
/** Reminders one person can send a day, one per friend. */
export const GIFTS_PER_DAY = 3;

export const goalBonus = (target: number) => target * GOAL_BONUS_PER_TARGET;

/** Coins a day of records earns: each record, plus the bonus once the goal is met. */
export const coinsForDay = (records: number, target: number) =>
  records * COINS_PER_RECORD + (records >= target ? goalBonus(target) : 0);

/** Coins a day's step count earns, adding each tier it reaches. */
export const coinsForSteps = (steps: number | null | undefined) =>
  STEP_TIERS.reduce((sum, tier) => sum + ((steps ?? 0) >= tier.steps ? tier.coins : 0), 0);

/** Everything the purchases give, packages opened into their contents. */
export function ownedItems(purchased: Iterable<string>) {
  const owned = new Set<string>();
  for (const id of purchased) {
    owned.add(id);
    for (const content of shopItem(id)?.includes ?? []) owned.add(content);
  }
  return owned;
}

/** The catalog entry for an id; only the catalog's own keys, never Object.prototype names. */
export const shopItem = (id: string) =>
  Object.hasOwn(SHOP_CATALOG, id) ? SHOP_CATALOG[id] : undefined;

/** A package gives only its contents, so it is owned once all of them are, however they were bought. */
export function alreadyOwned(id: string, owned: ReadonlySet<string>) {
  const includes = shopItem(id)?.includes;
  return includes?.length ? includes.every((content) => owned.has(content)) : owned.has(id);
}
