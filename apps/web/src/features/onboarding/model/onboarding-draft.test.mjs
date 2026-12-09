import assert from 'node:assert/strict';
import test from 'node:test';

import { readStoredDraft, writeStoredDraft } from './onboarding-draft.ts';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

test('an unfinished onboarding is restored per user', () => {
  const storage = memoryStorage();
  const draft = { nickname: '커밋', ageGroup: 'TEEN', avatar: { hair: 'none' } };
  writeStoredDraft(storage, 'user-a', { step: 3, draft });
  assert.deepEqual(readStoredDraft(storage, 'user-a'), { step: 3, draft });
  assert.equal(readStoredDraft(storage, 'user-b'), null);
  writeStoredDraft(storage, 'user-a', null);
  assert.equal(readStoredDraft(storage, 'user-a'), null);
});

test('malformed or out-of-range drafts start over', () => {
  const storage = memoryStorage();
  storage.setItem('commit-health:onboarding:u', '{not json');
  assert.equal(readStoredDraft(storage, 'u'), null);
  storage.setItem('commit-health:onboarding:u', JSON.stringify({ step: 9, draft: {} }));
  assert.equal(readStoredDraft(storage, 'u'), null);
});

test('storage failures never break onboarding', () => {
  const broken = {
    getItem() {
      throw new Error('denied');
    },
    setItem() {
      throw new Error('denied');
    },
    removeItem() {
      throw new Error('denied');
    },
  };
  assert.equal(readStoredDraft(broken, 'u'), null);
  assert.doesNotThrow(() => writeStoredDraft(broken, 'u', { step: 1, draft: {} }));
});
