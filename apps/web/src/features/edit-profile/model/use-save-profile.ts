'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';

import { profileKey, type Profile, type ProfileInput } from '@/entities/profile';
import { csrfHeaders } from '@/entities/session';
import { apiClient } from '@/shared/api';

/** `PUT /api/profile` replaces the whole profile, so a change is merged into the current one. */
export function useSaveProfile(userId: string, profile: Profile) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (change: Partial<ProfileInput>) => {
      const input: ProfileInput = {
        nickname: profile.nickname,
        ageGroup: profile.ageGroup,
        avatar: profile.avatar,
        ...profile.goals,
        ...change,
      };
      return (
        await apiClient.put<{ profile: Profile }>('profile', input, {
          headers: await csrfHeaders(userId),
        })
      ).data.profile;
    },
    onSuccess: (saved) => queryClient.setQueryData(profileKey(userId), saved),
  });
}

export const isNicknameTaken = (error: unknown) =>
  isAxiosError(error) && error.response?.status === 409;
