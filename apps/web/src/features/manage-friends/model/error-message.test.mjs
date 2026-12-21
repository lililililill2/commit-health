import assert from 'node:assert/strict';
import test from 'node:test';

import { friendErrorMessage } from './error-message.ts';

const fallback = '다시 시도해 주세요.';
const failure = (status, message) => ({ response: { status, data: { message } } });

test('friendErrorMessage shows the server message for expected request errors', () => {
  assert.equal(
    friendErrorMessage(failure(404, '그 이름의 사용자를 찾지 못했어요.'), fallback),
    '그 이름의 사용자를 찾지 못했어요.',
  );
  assert.equal(friendErrorMessage(failure(409, '이미 친구예요.'), fallback), '이미 친구예요.');
});

test('friendErrorMessage hides validation arrays, sign-out, server and network errors', () => {
  assert.equal(friendErrorMessage(failure(400, ['nickname must match']), fallback), fallback);
  assert.equal(friendErrorMessage(failure(401, 'Unauthorized'), fallback), fallback);
  assert.equal(friendErrorMessage(failure(500, 'Internal server error'), fallback), fallback);
  assert.equal(friendErrorMessage(new Error('Network Error'), fallback), fallback);
  assert.equal(friendErrorMessage(null, fallback), fallback);
});
