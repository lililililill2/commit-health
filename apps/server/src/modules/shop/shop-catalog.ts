/**
 * Prices the server charges. Every theme redesigns each part of the room (`berry-bed`) and is
 * sold whole as a set (`berry-set`). The web lists the same ids with names and colours
 * (apps/web/src/entities/room-design/model/catalog.ts); keep the two in step.
 */
export const ROOM_THEMES = ['berry', 'night', 'forest', 'retro'] as const;
/** Price of one design for each part of the room. */
export const ROOM_SLOTS = {
  wall: 130,
  sky: 130,
  bed: 130,
  desk: 110,
  table: 110,
  coffee: 100,
  rug: 90,
} as const;
export const SET_PRICE = 640;

interface CatalogItem {
  price: number;
  /** Part of the room it changes; a set has none of its own. */
  slot?: string;
  includes?: string[];
}

export const SHOP_CATALOG: Readonly<Record<string, CatalogItem>> = Object.fromEntries(
  ROOM_THEMES.flatMap((theme): [string, CatalogItem][] => {
    const parts = Object.entries(ROOM_SLOTS).map(([slot, price]): [string, CatalogItem] => [
      `${theme}-${slot}`,
      { price, slot },
    ]);
    return [...parts, [`${theme}-set`, { price: SET_PRICE, includes: parts.map(([id]) => id) }]];
  }),
);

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

/** The single designs an item puts on the room: itself, or everything in a set. */
export const designsOf = (id: string) =>
  (shopItem(id)?.includes ?? [id]).flatMap((itemId) => {
    const slot = shopItem(itemId)?.slot;
    return slot ? [{ slot, itemId }] : [];
  });
