'use client';

import { useMutation, useQuery } from '@tanstack/react-query';

import { csrfHeaders } from '@/entities/session';
import { apiClient } from '@/shared/api';

import type { RetroChart } from './retro-visual';
import type { RetroPeriod, RetroStatus } from './retrospective';

export interface Retrospective {
  period: RetroPeriod;
  from: string;
  to: string;
  lines: string[];
  /** False when there was too little to look back on and the character only asks for records. */
  complete: boolean;
  /** The period's own numbers for the chart beside each line. */
  chart?: RetroChart;
}

/** The first look back of the day is worded by AI, which the server gives up to 20 seconds. */
const AI_TIMEOUT_MS = 25_000;

/** The character's lines for a period ending yesterday; they only change once a day. */
export function useRetrospective(userId: string, period: RetroPeriod | null) {
  return useQuery({
    queryKey: ['retrospective', userId, period],
    enabled: period !== null,
    staleTime: 10 * 60_000,
    retry: 1,
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<Retrospective>(`retrospectives/${period}`, {
          signal,
          timeout: AI_TIMEOUT_MS,
        })
      ).data,
  });
}

/**
 * Coins for hearing a look back to the end, once a day. The save hook in `shared/api` makes the
 * coin chip recount right after.
 */
export function useRetrospectiveReward(userId: string) {
  return useMutation({
    mutationFn: async (period: RetroPeriod) =>
      (
        await apiClient.post<{ rewarded: boolean; coins: number }>(
          `retrospectives/${period}/reward`,
          undefined,
          { headers: await csrfHeaders(userId), timeout: AI_TIMEOUT_MS },
        )
      ).data,
  });
}

/**
 * Which periods can be looked back on yet. They end yesterday, so this only changes at
 * midnight; cheap on the server (no AI).
 */
export function useRetrospectiveStatus(userId: string) {
  return useQuery({
    queryKey: ['retrospective', userId, 'status'],
    staleTime: 10 * 60_000,
    queryFn: async ({ signal }) =>
      (await apiClient.get<RetroStatus>('retrospectives', { signal })).data,
  });
}
