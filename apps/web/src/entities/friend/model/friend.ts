'use client';

import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/shared/api';

/** Character parts by name, as saved in the profile; kept for showing the friend's room later. */
type AvatarParts = Record<string, string>;

/** Room objects named as in the room model; true means saved today. */
export interface FriendRoomRecords {
  sleep: boolean;
  caffeine: boolean;
  condition: boolean;
  meal: boolean;
  stretch: boolean;
  meditate: boolean;
  steps: boolean;
}

export interface Friend {
  /** Friendship id, used to remove the friend. */
  id: string;
  nickname: string;
  avatar: AvatarParts;
  /** How many of the six daily records the friend saved today; never the values. */
  doneToday: number;
  /** The friend's own daily goal: 2, 4 or 6 records. */
  dailyRecordTarget: number;
  done: FriendRoomRecords;
  /** Whether the user already sent this friend today's reminder. */
  giftedToday: boolean;
  since: string;
}

export interface ReceivedRequest {
  id: string;
  nickname: string;
  avatar: AvatarParts;
  requestedAt: string;
}

export interface SentRequest {
  id: string;
  nickname: string;
  requestedAt: string;
}

export interface FriendsOverview {
  friends: Friend[];
  received: ReceivedRequest[];
  sent: SentRequest[];
}

export const friendsKey = (userId: string | undefined) => ['friends', userId] as const;

export function useFriends(userId: string | undefined) {
  return useQuery({
    queryKey: friendsKey(userId),
    enabled: Boolean(userId),
    queryFn: async ({ signal }) =>
      (await apiClient.get<FriendsOverview>('friends', { signal })).data,
  });
}

export interface FriendRoom {
  nickname: string;
  avatar: AvatarParts;
  dailyRecordTarget: number;
  doneToday: number;
  done: FriendRoomRecords;
  /** Shop designs the friend put on the room; missing from a server older than room designs. */
  designs?: string[];
  /** Records per day over the last weeks, counts only. */
  heatmap: { from: string; today: string; days: { date: string; count: number }[] };
}

export const friendRoomKey = (userId: string | undefined, id: string) =>
  ['friends', userId, 'room', id] as const;

export function useFriendRoom(userId: string | undefined, id: string) {
  return useQuery({
    queryKey: friendRoomKey(userId, id),
    enabled: Boolean(userId),
    queryFn: async ({ signal }) =>
      (await apiClient.get<FriendRoom>(`friends/${encodeURIComponent(id)}/room`, { signal })).data,
    // A friend who was removed or never existed stays missing; retrying will not help.
    retry: (count, error) =>
      (error as { response?: { status?: number } }).response?.status !== 404 && count < 2,
  });
}
