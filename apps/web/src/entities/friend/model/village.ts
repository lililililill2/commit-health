'use client';

import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/shared/api';

import type { FriendRoom } from './friend';

/** Someone who is not a friend yet, living in today's village. */
export interface Villager {
  nickname: string;
  avatar: Record<string, string>;
  dailyRecordTarget: number;
  /** How many of the six daily records they saved today; never the values. */
  doneToday: number;
  /** Who already asked to be friends, if anyone; `friend` once the request went through. */
  request: 'sent' | 'received' | 'friend' | null;
}

export interface Village {
  /** Which of today's towns this is, counted from 0. */
  town: number;
  towns: number;
  villagers: Villager[];
}

export const villageKey = (userId: string | undefined, town: number) =>
  ['village', userId, town] as const;

/** The same neighbours all day; asked again on the next visit so requests stay current. */
export function useVillage(userId: string | undefined, town: number) {
  return useQuery({
    queryKey: villageKey(userId, town),
    enabled: Boolean(userId),
    // A refetch while walking would rebuild the village around the user.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<Village>('friends/village', { params: { town }, signal })).data,
  });
}

export function useVillagerRoom(userId: string | undefined, nickname: string) {
  return useQuery({
    queryKey: ['village', userId, 'room', nickname],
    enabled: Boolean(userId),
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<FriendRoom>(`friends/village/${encodeURIComponent(nickname)}/room`, {
          signal,
        })
      ).data,
    // Someone who left today's village stays missing; retrying will not help.
    retry: (count, error) =>
      (error as { response?: { status?: number } }).response?.status !== 404 && count < 2,
  });
}
