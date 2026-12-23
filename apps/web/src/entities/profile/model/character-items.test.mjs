import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';

import { AVATAR_OPTIONS, randomAvatar } from './avatar-options.ts';
import { CHARACTER_ITEMS } from './character-items.ts';
import { CHARACTER_ITEMS as SERVER_ITEMS } from '../../../../../server/src/modules/shop/shop-catalog.ts';

test('the server sells the same character props for the same prices', () => {
  const web = CHARACTER_ITEMS.map(({ id, price }) => [id, { price }]);
  assert.deepEqual(Object.fromEntries(web), SERVER_ITEMS);
});

test('every character prop can be worn and has a shop picture', () => {
  for (const { id } of CHARACTER_ITEMS) {
    assert.ok(AVATAR_OPTIONS.prop.includes(id), id);
    assert.ok(existsSync(new URL(`../../../../public/shop/${id}.webp`, import.meta.url)), id);
  }
});

test('a random character wears only the props it may use', () => {
  const last = () => 0.999;
  assert.equal(randomAvatar(['none', 'glasses'], last).prop, 'glasses');
  assert.equal(randomAvatar(['none', 'santa-hat'], last).prop, 'santa-hat');
});
