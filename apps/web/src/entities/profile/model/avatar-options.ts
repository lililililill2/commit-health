/**
 * Character parts. Keep in sync with the server whitelist
 * (`apps/server/src/modules/profile/avatar-options.ts`) and the models in
 * `public/models/characters`.
 */
export const AVATAR_OPTIONS = {
  hair: [
    'none',
    'female-a',
    'female-b',
    'female-c',
    'female-e',
    'female-f',
    'male-a',
    'male-d',
    'male-e',
    'male-f',
    'male-g',
  ],
  hcol: ['0', '1', '2', '3', '4', '5', '6', '7'],
  eye: [
    'round-m',
    'round-l',
    'round-s',
    'e-smile',
    'e-oval',
    'e-lash',
    'e-sleepy',
    'e-wink',
    'female-a',
    'female-f',
    'male-a',
    'male-e',
    'male-f',
    'soldier',
  ],
  mouth: ['male-a', 'male-f', 'm-grin', 'm-o', 'm-line', 'm-cat', 'm-tongue'],
  nose: ['none', 'male-c', 'male-b'],
  beard: ['none', 'male-b'],
  skin: ['0', '1', '2', '3'],
  body: ['male-b', 'female-b', 'male-a', 'female-a', 'female-c', 'female-d', 'male-d', 'male-c'],
  top: ['0', '1', '2', '3', '4', '5', '6', '7'],
  bot: ['0', '1', '2', '3', '4', '5', '6'],
  prop: ['none', 'glasses', 'sunglasses'],
} as const;

export type AvatarPart = keyof typeof AVATAR_OPTIONS;
export type Avatar = { [K in AvatarPart]: (typeof AVATAR_OPTIONS)[K][number] };

/** [palette row, palette column, swatch colour] in `colormap.png` (8×4 cells). */
export type PaletteCell = readonly [number, number, string];

export const SKIN_PALETTE: readonly PaletteCell[] = [
  [2, 0, '#F0956A'],
  [2, 1, '#A85D40'],
  [2, 2, '#F2BD95'],
  [2, 3, '#FDE3C5'],
];
/** Index 0 keeps each model's own colour. */
export const HAIR_PALETTE: readonly (PaletteCell | null)[] = [
  null,
  [3, 3, '#3a3a40'],
  [2, 1, '#A85D40'],
  [2, 0, '#F0956A'],
  [2, 5, '#FFC44A'],
  [3, 1, '#676688'],
  [3, 4, '#8a8a99'],
  [1, 2, '#9b6fe0'],
];
export const TOP_PALETTE: readonly (PaletteCell | null)[] = [
  null,
  [3, 7, '#f4f4f6'],
  [3, 4, '#8a8a99'],
  [3, 3, '#3a3a40'],
  [3, 6, '#9aa3c0'],
  [3, 2, '#a9a6cf'],
  [1, 1, '#bcd8f6'],
  [2, 4, '#5fc98e'],
];
export const BOTTOM_PALETTE: readonly (PaletteCell | null)[] = [
  null,
  [3, 6, '#9aa3c0'],
  [3, 3, '#3a3a40'],
  [3, 5, '#4d5060'],
  [3, 4, '#8a8a99'],
  [3, 1, '#676688'],
  [3, 7, '#f4f4f6'],
];

export const DEFAULT_AVATAR: Avatar = {
  hair: 'male-a',
  hcol: '0',
  eye: 'round-m',
  mouth: 'male-a',
  nose: 'none',
  beard: 'none',
  skin: '2',
  body: 'male-a',
  top: '1',
  bot: '1',
  prop: 'none',
};

/** A look from outside the app: only parts that exist are kept, the rest fall back to the default. */
export function readAvatar(value: unknown): Avatar {
  const given = Object(value) as Record<string, unknown>;
  const parts = (Object.keys(AVATAR_OPTIONS) as AvatarPart[]).map((part) => [
    part,
    AVATAR_OPTIONS[part].find((option) => option === given[part]) ?? DEFAULT_AVATAR[part],
  ]);
  return Object.fromEntries(parts) as Avatar;
}

/** Outfits whose own colours look best untinted. */
const PLAIN_OUTFITS = new Set(['female-d', 'male-c', 'male-d']);

/** Picking an outfit resets its colours to that outfit's defaults. */
export function withBody(avatar: Avatar, body: Avatar['body']): Avatar {
  const plain = PLAIN_OUTFITS.has(body);
  return { ...avatar, body, top: plain ? '0' : '1', bot: plain ? '0' : '1' };
}

export function randomAvatar(random: () => number = Math.random): Avatar {
  const pick = <K extends AvatarPart>(part: K) => {
    const values = AVATAR_OPTIONS[part];
    return values[Math.floor(random() * values.length)] as Avatar[K];
  };
  const plainFace = random() < 0.6;
  return {
    hair: pick('hair'),
    hcol: pick('hcol'),
    eye: pick('eye'),
    mouth: pick('mouth'),
    nose: plainFace ? 'none' : pick('nose'),
    beard: plainFace ? 'none' : pick('beard'),
    skin: pick('skin'),
    body: pick('body'),
    // Skip the "model colour" entry so random outfits are always tinted.
    top: AVATAR_OPTIONS.top[1 + Math.floor(random() * (AVATAR_OPTIONS.top.length - 1))],
    bot: AVATAR_OPTIONS.bot[1 + Math.floor(random() * (AVATAR_OPTIONS.bot.length - 1))],
    prop: pick('prop'),
  };
}
