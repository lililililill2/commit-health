'use client';

import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/shared/api';

export const DAILY_RECORD_KINDS = [
  'sleep',
  'condition',
  'meal',
  'caffeine',
  'stretching',
  'meditation',
  'steps',
] as const;
export type DailyRecordKind = (typeof DAILY_RECORD_KINDS)[number];

export const isDailyRecordKind = (value: unknown): value is DailyRecordKind =>
  DAILY_RECORD_KINDS.includes(value as DailyRecordKind);

export interface DailyValue {
  date: string;
  /**
   * sleep: minutes · condition: score · meal: main meals (snacks excluded) · caffeine: mg ·
   * stretching: sessions · meditation: minutes · steps: steps
   */
  value: number;
  /** Meditation sessions that day. */
  count?: number;
  /** Phone distance that day. */
  distanceMeters?: number;
}

/** `GET /api/records/daily/:kind`: days with a record from the 1st of last month to today. */
export interface DailyRecord {
  today: string;
  from: string;
  days: DailyValue[];
}

/** Without `kind` it matches every record kind, for refreshing after a save. */
export const dailyRecordKey = (userId: string | undefined, kind?: DailyRecordKind | null) =>
  kind === undefined
    ? (['record-daily', userId] as const)
    : (['record-daily', userId, kind] as const);

export function useDailyRecord(userId: string | undefined, kind: DailyRecordKind | null) {
  return useQuery({
    queryKey: dailyRecordKey(userId, kind),
    enabled: Boolean(userId && kind),
    staleTime: 0,
    queryFn: async ({ signal }) =>
      (await apiClient.get<DailyRecord>(`records/daily/${kind}`, { signal })).data,
  });
}
