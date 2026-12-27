'use client';

import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/shared/api';

import type { Avatar } from './avatar-options';

export type AgeGroup = 'TEEN' | 'ADULT';

export interface ProfileGoals {
  /** How many of the daily records the user aims for: 2, 4 or 6. */
  dailyRecordTarget: number;
  sleepGoalMinutes: number;
  caffeineLimitMg: number;
  stretchingPerWeek: number;
  meditationPerWeek: number;
  stepsGoal: number;
}

export interface Profile {
  nickname: string;
  ageGroup: AgeGroup;
  goals: ProfileGoals;
  avatar: Avatar;
  /** Whether people who are not friends yet can meet the user in the village. */
  showInVillage: boolean;
  createdAt: string;
}

/** Body of `PUT /api/profile`. */
export type ProfileInput = Pick<Profile, 'nickname' | 'ageGroup' | 'avatar'> & ProfileGoals;

export const NICKNAME_PATTERN = /^[가-힣A-Za-z0-9]{2,10}$/;
export const AGE_GROUP_LABEL: Record<AgeGroup, string> = { TEEN: '청소년', ADULT: '성인' };
/** Adult limit is 400mg; teens 2.5mg/kg/day (about 125mg at 50kg), per MFDS guidance. */
export const DEFAULT_CAFFEINE_LIMIT: Record<AgeGroup, number> = { TEEN: 125, ADULT: 400 };
export const DAILY_TARGETS = [
  { value: 2, label: '간단히' },
  { value: 4, label: '꾸준히' },
  { value: 6, label: '열심히' },
] as const;

export const profileKey = (userId: string | undefined) => ['profile', userId] as const;

/** `null` means the user has not finished onboarding. */
export function useProfile(userId: string | undefined) {
  return useQuery({
    queryKey: profileKey(userId),
    enabled: Boolean(userId),
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ profile: Profile | null }>('profile', { signal })).data.profile,
    retry: false,
  });
}

export function formatSleepGoal(minutes: number) {
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)}시간 ${rest}분` : `${minutes / 60}시간`;
}
