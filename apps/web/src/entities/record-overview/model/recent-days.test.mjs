import assert from 'node:assert/strict';
import test from 'node:test';

import { recentDays } from './recent-days.ts';

test('recentDays fills the last days up to today and keeps empty days as null', () => {
  const days = recentDays(
    {
      today: '2026-12-02',
      days: [
        { date: '2026-11-25', value: 1 },
        { date: '2026-11-30', value: 420 },
        { date: '2026-12-02', value: 0 },
      ],
    },
    4,
  );
  assert.deepEqual(days, [
    { date: '2026-11-29', value: null },
    { date: '2026-11-30', value: 420 },
    { date: '2026-12-01', value: null },
    { date: '2026-12-02', value: 0 },
  ]);
});

test('recentDays crosses month and year boundaries', () => {
  const dates = recentDays({ today: '2027-01-02', days: [] }, 3).map((day) => day.date);
  assert.deepEqual(dates, ['2026-12-31', '2027-01-01', '2027-01-02']);
});
