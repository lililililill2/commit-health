import assert from 'node:assert/strict';
import test from 'node:test';

import {
  SHOP_ITEMS,
  SHOP_TABS,
  itemsOf,
  packageContents,
  previewLayers,
  separatePrice,
} from './shop-catalog.ts';

test('every tab has goods and ids are unique', () => {
  for (const tab of SHOP_TABS) assert.ok(itemsOf(tab.id).length > 0, tab.id);
  assert.equal(new Set(SHOP_ITEMS.map((item) => item.id)).size, SHOP_ITEMS.length);
});

test('packages contain only existing single goods and cost less than buying them apart', () => {
  for (const item of itemsOf('package')) {
    const contents = packageContents(item);
    assert.equal(contents.length, item.includes?.length);
    assert.ok(contents.every((content) => content.tab !== 'package'));
    assert.ok(item.price < separatePrice(item));
  }
});

test('single goods keep only their own part of the preview clear', () => {
  assert.deepEqual(previewLayers('cosmetic'), ['character']);
  assert.deepEqual(previewLayers('furniture'), ['furniture']);
  assert.deepEqual(previewLayers('wallpaper'), ['walls']);
  assert.deepEqual(previewLayers('background'), ['background']);
});

test('a package keeps every part its contents change clear', () => {
  const night = SHOP_ITEMS.find((item) => item.id === 'all-nighter');
  assert.deepEqual(previewLayers('package', night), ['character', 'furniture', 'background']);
  assert.deepEqual(previewLayers('package'), ['character', 'furniture', 'walls', 'background']);
});
