/**
 * Prices the server charges. A design changes one part of the room and is named after it
 * (`bed-tent`); sets sell several designs together. The web lists the same ids with names
 * (apps/web/src/entities/room-design/model/catalog.ts), and a web test compares the two.
 */
const DESIGNS: Readonly<Record<string, { price: number; names: readonly string[] }>> = {
  world: {
    price: 200,
    names: [
      'camp',
      'cherry',
      'autumn',
      'snow',
      'beach',
      'city',
      'mars',
      'pumpkin',
      'space',
      'cloud',
      'desert',
      'farm',
    ],
  },
  wall: {
    price: 130,
    names: [
      'log',
      'birch',
      'brick',
      'whitebrick',
      'castle',
      'crypt',
      'cream',
      'pink',
      'green',
      'ship',
      'sea',
      'diner',
      'panel',
      'heart',
      'star',
      'cloud',
      'honey',
    ],
  },
  floor: {
    price: 100,
    names: [
      'walnut',
      'white',
      'pink',
      'dark',
      'herring',
      'checker',
      'mint',
      'stone',
      'metal',
      'grass',
      'sand',
      'tatami',
    ],
  },
  bed: {
    price: 150,
    names: ['cozy', 'princess', 'bunk', 'tent', 'boat', 'sled', 'coffin', 'capsule'],
  },
  desk: { price: 130, names: ['study', 'gaming', 'white', 'cockpit', 'retro', 'treasure'] },
  shelf: { price: 110, names: ['wood', 'books', 'tv', 'treasure', 'presents', 'crypt', 'science'] },
  table: { price: 120, names: ['round', 'burger', 'mint', 'low', 'picnic', 'campfire'] },
  coffee: { price: 120, names: ['fridge', 'stove', 'bar', 'barrel', 'diner'] },
  living: {
    price: 120,
    names: ['sofa', 'reading', 'music', 'bath', 'xmas', 'train', 'snowman', 'pumpkin', 'rocket'],
  },
  rug: { price: 80, names: ['ocean', 'sunny', 'rose', 'lime', 'violet', 'red', 'sand', 'grass'] },
  plant: {
    price: 70,
    names: ['cactus', 'desert', 'palm', 'xmas', 'mushroom', 'lantern', 'flower'],
  },
  // Follows the character around the room; one at a time, like any other part.
  pet: { price: 500, names: ['cat', 'dog', 'rabbit', 'duck', 'penguin'] },
};

const SETS: Readonly<Record<string, { price: number; includes: string[] }>> = {
  'cozy-set': {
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
  'camp-set': {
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
  'snow-set': {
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
  'pirate-set': {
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
  'mars-set': {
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
  'pumpkin-set': {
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
  'diner-set': {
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
  'cherry-set': {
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
};

/**
 * Character props, named after the avatar `head` value they unlock. The web lists the same ids
 * (apps/web/src/entities/profile/model/character-items.ts), and a web test compares the two.
 */
export const CHARACTER_ITEMS: Readonly<Record<string, { price: number }>> = {
  'santa-hat': { price: 150 },
  sprout: { price: 80 },
  'fried-egg': { price: 100 },
  'mini-crown': { price: 300 },
  'sleep-mask': { price: 120 },
  headset: { price: 180 },
  'coffee-cup': { price: 120 },
};

interface CatalogItem {
  price: number;
  /** Part of the room it changes; a set or a character prop has none of its own. */
  slot?: string;
  includes?: string[];
}

const ENTRIES: [string, CatalogItem][] = [
  ...Object.entries(SETS),
  ...Object.entries(CHARACTER_ITEMS),
  ...Object.entries(DESIGNS).flatMap(([slot, { price, names }]) =>
    names.map((name): [string, CatalogItem] => [`${slot}-${name}`, { price, slot }]),
  ),
];
export const SHOP_CATALOG: Readonly<Record<string, CatalogItem>> = Object.fromEntries(ENTRIES);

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

/** Whether a head prop has to be bought before it can be worn. */
export const isCharacterItem = (id: string) => Object.hasOwn(CHARACTER_ITEMS, id);

/** The catalog entry for an id; only the catalog's own keys, never Object.prototype names. */
export const shopItem = (id: string) =>
  Object.hasOwn(SHOP_CATALOG, id) ? SHOP_CATALOG[id] : undefined;

/** A package gives only its contents, so it is owned once all of them are, however they were bought. */
export function alreadyOwned(id: string, owned: ReadonlySet<string>) {
  const includes = shopItem(id)?.includes;
  return includes?.length ? includes.every((content) => owned.has(content)) : owned.has(id);
}

/** The single designs an item puts on the room: itself, everything in a set, or no character prop. */
export const designsOf = (id: string) =>
  (shopItem(id)?.includes ?? [id]).flatMap((itemId) => {
    const slot = shopItem(itemId)?.slot;
    return slot ? [{ slot, itemId }] : [];
  });
