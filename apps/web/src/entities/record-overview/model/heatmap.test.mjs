import assert from 'node:assert/strict';
import test from 'node:test';

import { buildHeatmap, buildMonth, heatLevel } from './heatmap.ts';

test('heat levels: empty, 1–2, 3–4, 5–6 records', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(heatLevel), [0, 1, 1, 2, 2, 3, 3]);
});

test('lays out Monday-first weeks up to the current week', () => {
  const weeks = buildHeatmap('2025-12-01', '2026-12-02', [
    { date: '2025-12-01', count: 2 },
    { date: '2026-12-02', count: 6 },
  ]);
  assert.equal(weeks.length, 53);
  assert.ok(weeks.every((week) => week.days.length === 7));
  assert.deepEqual(weeks[0].days[0], { date: '2025-12-01', count: 2, level: 1, future: false });
  const last = weeks.at(-1).days;
  assert.equal(last[0].date, '2026-11-30');
  assert.deepEqual(last[2], { date: '2026-12-02', count: 6, level: 3, future: false });
  assert.equal(last[3].future, true);
});

test('labels the week holding the 1st of each month', () => {
  const weeks = buildHeatmap('2025-12-01', '2026-12-02', []);
  assert.equal(weeks[0].month, '12월');
  assert.equal(weeks[1].month, null);
  // Jan 1 2026 is a Thursday in the week of Dec 29.
  assert.equal(weeks[4].month, '1월');
  assert.equal(weeks.filter((week) => week.month).length, 13);
});

test('lays out the whole month of today, Monday first', () => {
  const { offset, cells } = buildMonth('2026-12-23', [
    { date: '2026-11-30', count: 6 },
    { date: '2026-12-01', count: 3 },
  ]);
  // Dec 1 2026 is a Tuesday.
  assert.equal(offset, 1);
  assert.equal(cells.length, 31);
  assert.deepEqual(cells[0], { date: '2026-12-01', count: 3, level: 2, future: false });
  assert.equal(cells[22].future, false);
  assert.equal(cells[23].future, true);
  assert.equal(buildMonth('2027-02-10', []).cells.length, 28);
});
