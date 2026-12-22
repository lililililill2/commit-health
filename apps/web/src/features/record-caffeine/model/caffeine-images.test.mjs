import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { caffeinePhoto, caffeinePhotoFiles, caffeinePhotoProducts } from './caffeine-images.ts';

const photos = new URL('../../../../public/caffeine/', import.meta.url);
const catalog = readFileSync(
  new URL('../../../../../server/src/modules/caffeine/caffeine-catalog.ts', import.meta.url),
  'utf8',
);
const catalogIds = new Set([...catalog.matchAll(/\[\s*'([a-z0-9-]+)',\s*'/g)].map((m) => m[1]));

test('every mapped photo exists and every photo file is used', () => {
  for (const file of caffeinePhotoFiles) {
    assert.ok(existsSync(new URL(`${file}.webp`, photos)), `${file}.webp is missing`);
  }
  assert.deepEqual(
    readdirSync(photos)
      .map((name) => name.replace(/\.webp$/, ''))
      .sort(),
    [...caffeinePhotoFiles].sort(),
  );
});

test('photos are keyed by real catalog ids', () => {
  assert.ok(catalogIds.size > 0);
  for (const id of caffeinePhotoProducts) {
    assert.ok(catalogIds.has(id), `${id} is not in the caffeine catalog`);
    assert.match(caffeinePhoto(id) ?? '', /^\/caffeine\/.+\.webp$/);
  }
  assert.equal(caffeinePhoto('eolbaksa-original-355'), undefined);
});
