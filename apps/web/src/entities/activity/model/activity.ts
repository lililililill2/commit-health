'use client';

import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/shared/api';
import { refetchUntilDayEnds } from '@/shared/lib';

export type ActivityKind =
  | 'meditation'
  | 'shoulder-cross-body'
  | 'upper-body-stretch'
  | 'neck-stretch'
  | 'arms-forward-stretch';
export interface ActivitySession {
  id: string;
  kind: ActivityKind;
  status: string;
  startedAt: string;
  durationSeconds: number;
}
export interface ActivityDay {
  recordDate: string;
  dayEndsAt: string;
  /** `note` is the short word left with the score, from the website or the desktop widget. */
  condition: { score: number; note: string | null; updatedAt: string } | null;
  meditation: { count: number; seconds: number };
  stretching: { count: number; seconds: number };
  activeSession: ActivitySession | null;
}
export const activityQueryKey = (userId: string | undefined) =>
  ['activity', 'today', userId] as const;
export function useTodayActivity(userId: string | undefined) {
  return useQuery({
    queryKey: activityQueryKey(userId),
    enabled: Boolean(userId),
    staleTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<ActivityDay>('activity/today', { signal })).data,
    refetchInterval: ({ state: { data } }) =>
      refetchUntilDayEnds(data?.dayEndsAt, data?.activeSession ? 4_000 : 60_000),
  });
}
