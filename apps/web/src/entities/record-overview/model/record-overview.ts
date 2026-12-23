'use client';

import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/shared/api';

import type { DayCount } from './heatmap';

/** `GET /api/records/overview`: a year of daily record counts and short summaries. */
export interface RecordOverview {
  today: string;
  /** Monday the heatmap starts on (53 weeks including the current one). */
  from: string;
  /** Only days with at least one record. */
  days: DayCount[];
  recordedDays: number;
  /** Days in a row with a record, ending today or yesterday. */
  streak: number;
  summary: {
    /** Averages cover the last 7 Korean days; null when nothing was recorded. */
    sleep: { averageMinutes: number | null };
    condition: { averageScore: number | null };
    meal: { mealsPerDay: number | null; kcalPerDay: number | null };
    caffeine: { averageMg: number | null };
    stretching: { thisWeek: number };
    meditation: { thisMonthMinutes: number };
    steps: { averageSteps: number | null };
  };
}

export const recordOverviewKey = (userId: string | undefined) =>
  ['record-overview', userId] as const;

export function useRecordOverview(userId: string | undefined) {
  return useQuery({
    queryKey: recordOverviewKey(userId),
    enabled: Boolean(userId),
    // Records change in the room, so the page always loads the latest on open.
    staleTime: 0,
    queryFn: async ({ signal }) =>
      (await apiClient.get<RecordOverview>('records/overview', { signal })).data,
  });
}
