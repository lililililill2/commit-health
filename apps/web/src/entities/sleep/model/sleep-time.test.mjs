import assert from 'node:assert/strict';
import test from 'node:test';

import {
  sleepTimeOptions,
  sleepHourOptions,
  sleepDuration,
  formatSleepDuration,
  formatSleepTime,
  shiftSleepTime,
  suggestedSleepTimes,
} from './sleep-time.ts';

test('15-minute adjustments wrap midnight and preserve empty values', () => {
  assert.equal(shiftSleepTime('23:45', 15), '00:00');
  assert.equal(shiftSleepTime('00:00', -15), '23:45');
  assert.equal(shiftSleepTime('', 15), '');
  assert.equal(shiftSleepTime('07:00', 1), '07:00');
});

test('time choices cover the day in 96 unique 15-minute intervals', () => {
  assert.equal(sleepTimeOptions.length, 96);
  assert.equal(new Set(sleepTimeOptions).size, 96);
  assert.equal(sleepTimeOptions[0], '00:00');
  assert.equal(sleepTimeOptions.at(-1), '23:45');
});

test('duration updates for same-day and overnight sleep', () => {
  assert.equal(sleepDuration('23:00', '07:15'), 495);
  assert.equal(sleepDuration('01:00', '06:30'), 330);
  assert.equal(sleepDuration('00:00', '00:15'), 15);
  assert.equal(sleepDuration('07:15', '07:00'), 1425);
});

test('empty, equal and non-quarter-hour times cannot be confirmed', () => {
  for (const [start, end] of [
    ['', '07:00'],
    ['23:00', ''],
    ['07:00', '07:00'],
    ['23:01', '07:00'],
    ['24:00', '07:00'],
  ])
    assert.equal(sleepDuration(start, end), null);
});

test('saved times display in Korean time regardless of browser time zone', () => {
  assert.equal(formatSleepTime('2026-11-09T14:00:00.000Z'), '23:00');
  assert.equal(formatSleepTime('2026-11-09T22:15:00.000Z'), '07:15');
  assert.equal(formatSleepDuration(495), '8시간 15분');
  assert.equal(formatSleepDuration(480), '8시간');
  assert.equal(formatSleepDuration(15), '15분');
});

test('sleepSpan places a night on the 18:00–12:00 timeline', async () => {
  const { sleepSpan } = await import('./sleep-time.ts');
  assert.deepEqual(sleepSpan('00:00', '09:00'), { start: 6 / 18, end: 15 / 18 });
  assert.deepEqual(sleepSpan('22:30', '06:30'), { start: 4.5 / 18, end: 12.5 / 18 });
});

test('sleepSpan clips sleep outside the window and rejects invalid input', async () => {
  const { sleepSpan } = await import('./sleep-time.ts');
  assert.deepEqual(sleepSpan('16:00', '20:00'), { start: 0, end: 2 / 18 });
  assert.deepEqual(sleepSpan('10:00', '14:00'), { start: 16 / 18, end: 1 });
  assert.equal(sleepSpan('07:00', '07:00'), null);
  assert.equal(sleepSpan('', '07:00'), null);
});

test('suggested times wake at 07:00 after the sleep goal, crossing midnight when needed', () => {
  assert.deepEqual(suggestedSleepTimes(450), { bedtime: '23:30', wakeTime: '07:00' });
  assert.deepEqual(suggestedSleepTimes(480), { bedtime: '23:00', wakeTime: '07:00' });
  assert.deepEqual(suggestedSleepTimes(240), { bedtime: '03:00', wakeTime: '07:00' });
  assert.deepEqual(suggestedSleepTimes(720), { bedtime: '19:00', wakeTime: '07:00' });
  assert.equal(sleepDuration('23:30', '07:00'), 450);
});

test('suggested times round to 15 minutes and fall back without a usable goal', () => {
  assert.deepEqual(suggestedSleepTimes(457), { bedtime: '23:30', wakeTime: '07:00' });
  for (const goal of [undefined, 0, -30, 1_440, Number.NaN])
    assert.deepEqual(suggestedSleepTimes(goal), { bedtime: '23:00', wakeTime: '07:00' });
});

test('hour choices list the night from 20:00 to 07:00 first and still cover every hour', () => {
  assert.deepEqual(sleepHourOptions.slice(0, 12), [
    '20',
    '21',
    '22',
    '23',
    '00',
    '01',
    '02',
    '03',
    '04',
    '05',
    '06',
    '07',
  ]);
  assert.equal(sleepHourOptions.at(-1), '19');
  assert.equal(new Set(sleepHourOptions).size, 24);
});
