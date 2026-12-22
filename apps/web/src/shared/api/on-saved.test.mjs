import assert from 'node:assert/strict';
import test from 'node:test';

import { apiClient, onSaved } from './instance.ts';

const respond = (method, url) =>
  apiClient.interceptors.response.handlers[0].fulfilled({ config: { method, url } });

test('a successful save tells listeners, but reads, sign-in, shop and heartbeats do not', () => {
  let saves = 0;
  const stop = onSaved(() => (saves += 1));
  respond('put', 'meals/day');
  respond('post', 'sleep');
  respond('post', 'activity/sessions/x/meditation-complete');
  assert.equal(saves, 3);
  respond('get', 'meals');
  respond('post', 'auth/activity');
  respond('post', 'shop/purchases');
  respond('post', 'activity/sessions/x/heartbeat');
  assert.equal(saves, 3);
  stop();
  respond('put', 'meals/day');
  assert.equal(saves, 3);
});
