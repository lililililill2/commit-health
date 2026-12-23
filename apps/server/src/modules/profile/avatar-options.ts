/**
 * Allowed character parts. Must match the web character creator and the models in
 * `apps/web/public/models/characters`. Colour options are palette indices.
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
  prop: ['none', 'glasses', 'sunglasses', 'santa-hat'],
} as const;

export type AvatarPart = keyof typeof AVATAR_OPTIONS;
export type Avatar = { [K in AvatarPart]: (typeof AVATAR_OPTIONS)[K][number] };
