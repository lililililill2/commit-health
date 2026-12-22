import assert from 'node:assert/strict';
import test from 'node:test';

import { desktopHandoffUrl, parseDesktopHandoff } from './desktop-handoff.ts';

const challenge = 'c'.repeat(43);

test('accepts only an unprivileged loopback port and a PKCE challenge', () => {
  assert.deepEqual(parseDesktopHandoff('51234', challenge), { port: 51234, challenge });
  for (const port of [undefined, '', '80', '1023', '65536', '5123a', '0x1f90', '-5000']) {
    assert.equal(parseDesktopHandoff(port, challenge), null, String(port));
  }
  for (const value of [undefined, 'short', `${challenge}x`, `${'c'.repeat(42)}=`]) {
    assert.equal(parseDesktopHandoff('51234', value), null, String(value));
  }
});

test('sends the code only to the widget on this machine', () => {
  const url = new URL(desktopHandoffUrl({ port: 51234, challenge }, 'ABCD-EF&H'));
  assert.equal(url.origin, 'http://127.0.0.1:51234');
  assert.equal(url.pathname, '/callback');
  assert.equal(url.searchParams.get('code'), 'ABCD-EF&H');
});
