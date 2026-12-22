import assert from 'node:assert/strict';
import test from 'node:test';
import { createMeditationPlayer } from './meditation-player.ts';

function fixture(apiOverrides = {}, totalSeconds = 240) {
  let now = 0;
  let tick;
  const calls = { save: [], fail: [], ping: [] };
  const player = createMeditationPlayer({
    minimumSeconds: 180,
    totalSeconds,
    api: {
      start: async () => ({ id: 'meditation' }),
      heartbeat: async (id) => {
        calls.ping.push(id);
      },
      completeMeditation: async (...args) => {
        calls.save.push(args);
      },
      fail: async (id) => {
        calls.fail.push(id);
      },
      ...apiOverrides,
    },
    now: () => now,
    every(fn) {
      tick = fn;
      return () => {
        tick = undefined;
      };
    },
    onResult() {},
    describeError: () => 'Could not start',
  });
  return {
    player,
    calls,
    advance(seconds) {
      now += seconds * 1_000;
      tick?.();
    },
    ticking: () => tick !== undefined,
  };
}

const flush = () => new Promise(setImmediate);

test('paused time does not count, and the record saves once at 180 seconds', async () => {
  const f = fixture();
  await f.player.start();
  f.advance(80);
  await flush();
  f.player.togglePause();
  f.advance(30);
  await flush();
  assert.equal(f.player.getSnapshot().seconds, 80);
  assert.equal(f.player.getSnapshot().paused, true);
  // The session is kept alive while paused.
  assert.ok(f.calls.ping.length >= 2);
  f.player.togglePause();
  f.advance(99);
  await flush();
  assert.equal(f.calls.save.length, 0);
  f.advance(1);
  await flush();
  assert.deepEqual(f.calls.save, [['meditation', 180]]);
  assert.equal(f.player.getSnapshot().record, 'saved');
  assert.equal(f.player.getSnapshot().phase, 'active');
  f.advance(30);
  assert.equal(f.player.getSnapshot().seconds, 210);
  f.player.finish();
  assert.equal(f.player.getSnapshot().phase, 'finished');
  assert.equal(f.calls.save.length, 1);
  assert.deepEqual(f.calls.fail, []);
  assert.equal(f.ticking(), false);
});

test('the guide ends by itself at its total length', async () => {
  const f = fixture({}, 200);
  await f.player.start();
  f.advance(199);
  await flush();
  assert.equal(f.player.getSnapshot().phase, 'active');
  f.advance(5);
  await flush();
  const state = f.player.getSnapshot();
  assert.equal(state.phase, 'finished');
  assert.equal(state.seconds, 200);
  assert.equal(state.record, 'saved');
});

test('stopping before 180 seconds ends the session without saving', async () => {
  const f = fixture();
  await f.player.start();
  f.advance(100);
  f.player.finish();
  await flush();
  const state = f.player.getSnapshot();
  assert.equal(state.phase, 'finished');
  assert.match(state.message, /저장되지 않았어요/);
  assert.deepEqual(f.calls.save, []);
  assert.deepEqual(f.calls.fail, ['meditation']);
  f.player.leave();
  assert.equal(f.player.getSnapshot().phase, 'idle');
});

test('a lost connection before 180 seconds ends the meditation', async () => {
  const f = fixture({
    heartbeat: async () => {
      throw new Error('offline');
    },
  });
  await f.player.start();
  f.advance(5);
  await flush();
  assert.equal(f.player.getSnapshot().phase, 'finished');
  assert.match(f.player.getSnapshot().message, /연결이 끊겨/);
});

test('a retry after an uncertain save reuses the same activity id', async () => {
  const saves = [];
  const f = fixture({
    async completeMeditation(...args) {
      saves.push(args);
      if (saves.length === 1) throw new Error('lost response');
    },
  });
  await f.player.start();
  f.advance(180);
  await flush();
  assert.equal(f.player.getSnapshot().record, 'retry');
  f.player.retrySave();
  await flush();
  assert.equal(f.player.getSnapshot().record, 'saved');
  assert.deepEqual(saves, [
    ['meditation', 180],
    ['meditation', 180],
  ]);
  f.player.leave();
  assert.deepEqual(f.calls.fail, []);
});

test('leaving before the start response still cleans up the eventual session', async () => {
  let resolveStart;
  const f = fixture({
    start: () =>
      new Promise((resolve) => {
        resolveStart = resolve;
      }),
  });
  const starting = f.player.start();
  f.player.leave();
  resolveStart({ id: 'late' });
  await starting;
  assert.deepEqual(f.calls.fail, ['late']);
  assert.equal(f.player.getSnapshot().phase, 'idle');
});
