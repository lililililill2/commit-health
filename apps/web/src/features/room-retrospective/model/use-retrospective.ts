'use client';

import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/shared/api';

import type { RetroPeriod } from './retrospective';

export interface Retrospective {
  period: RetroPeriod;
  from: string;
  to: string;
  lines: string[];
}

/** The character's lines for a period ending yesterday; they only change once a day. */
export function useRetrospective(userId: string, period: RetroPeriod | null) {
  return useQuery({
    queryKey: ['retrospective', userId, period],
    enabled: period !== null,
    staleTime: 10 * 60_000,
    retry: 1,
    queryFn: async ({ signal }) =>
      (await apiClient.get<Retrospective>(`retrospectives/${period}`, { signal })).data,
  });
}
