import { describe, expect, it } from '@jest/globals';

import {
  average,
  dailyCounts,
  heatmapStart,
  mondayOf,
  previousMonthStart,
  recordStreak,
} from './records-overview.js';

describe('records overview', () => {
  it('starts weeks on Monday', () => {
    expect(mondayOf('2026-12-02')).toBe('2026-11-30'); // Wednesday
    expect(mondayOf('2026-11-30')).toBe('2026-11-30');
    expect(mondayOf('2026-12-06')).toBe('2026-11-30'); // Sunday
  });

  it('starts graphs on the 1st of last month, across the new year', () => {
    expect(previousMonthStart('2026-12-04')).toBe('2026-11-01');
    expect(previousMonthStart('2027-01-31')).toBe('2026-12-01');
  });

  it('shows the current week and the 52 weeks before it', () => {
    expect(heatmapStart('2026-12-02')).toBe('2025-12-01');
  });

  it('counts each record once per day and leaves out empty days', () => {
    expect(
      dailyCounts({
        sleep: ['2026-12-01', '2026-12-02'],
        caffeine: ['2026-12-02', '2026-12-02'],
        meal: [],
        condition: ['2026-12-02'],
        stretching: [],
        meditation: [],
      }),
    ).toEqual([
      { date: '2026-12-01', count: 1 },
      { date: '2026-12-02', count: 3 },
    ]);
  });

  it('keeps the streak alive until today ends', () => {
    const days = new Set(['2026-11-29', '2026-11-30', '2026-12-01']);
    expect(recordStreak(days, '2026-12-02')).toBe(3);
    expect(recordStreak(new Set([...days, '2026-12-02']), '2026-12-02')).toBe(4);
    expect(recordStreak(days, '2026-12-03')).toBe(0);
  });

  it('averages to the given digits and reports no data as null', () => {
    expect(average([3, 2, 3], 1)).toBe(2.7);
    expect(average([430, 450])).toBe(440);
    expect(average([])).toBeNull();
  });
});
