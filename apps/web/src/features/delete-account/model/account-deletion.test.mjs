import assert from 'node:assert/strict';
import test from 'node:test';

import {
  accountNoticeFrom,
  confirmsDeletion,
  purgeDayLabel,
  withoutAccountNotice,
} from './account-deletion.ts';

test('reads only the known account notices', () => {
  assert.equal(accountNoticeFrom('deleted'), 'deleted');
  assert.equal(accountNoticeFrom('restored'), 'restored');
  // A repeated parameter arrives as an array and is ignored.
  for (const value of [undefined, '', 'other', ['deleted', 'deleted']]) {
    assert.equal(accountNoticeFrom(value), null, String(value));
  }
});

test('drops the notice but keeps the rest of the address', () => {
  assert.equal(withoutAccountNotice('/', '?account=restored'), '/');
  assert.equal(withoutAccountNotice('/', '?x=1&account=deleted', '#top'), '/?x=1#top');
});

test('needs the exact confirmation word', () => {
  assert.equal(confirmsDeletion('탈퇴'), true);
  assert.equal(confirmsDeletion('  탈퇴 '), true);
  for (const typed of ['', '탈', '탈퇴합니다', 'delete']) {
    assert.equal(confirmsDeletion(typed), false, typed);
  }
});

test('names the purge day 30 days later in Korean time', () => {
  // 23:30 UTC is already the next day in Korea.
  assert.equal(purgeDayLabel(new Date('2026-12-24T23:30:00Z')), '2027년 1월 24일');
});
