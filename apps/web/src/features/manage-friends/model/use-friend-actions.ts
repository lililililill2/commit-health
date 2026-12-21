'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';

import { friendsKey } from '@/entities/friend';
import { csrfHeaders } from '@/entities/session';
import { apiClient } from '@/shared/api';

interface Owned {
  userId: string;
}

/** Writes that change the friends list; each refreshes it when done, even on failure. */
export function useFriendActions() {
  const queryClient = useQueryClient();
  const refresh = (_: unknown, __: unknown, { userId }: Owned) =>
    queryClient.invalidateQueries({ queryKey: friendsKey(userId) });

  const request = useMutation({
    mutationFn: async ({ userId, nickname }: Owned & { nickname: string }) =>
      (
        await apiClient.post<{ status: 'PENDING' | 'ACCEPTED' }>(
          'friends/requests',
          { nickname },
          { headers: await csrfHeaders(userId) },
        )
      ).data,
    onSettled: refresh,
  });
  const accept = useMutation({
    mutationFn: async ({ userId, id }: Owned & { id: string }) =>
      apiClient.post(`friends/requests/${id}/accept`, {}, { headers: await csrfHeaders(userId) }),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: async ({ userId, id }: Owned & { id: string }) =>
      apiClient.delete(`friends/${id}`, { headers: await csrfHeaders(userId) }),
    onSettled: refresh,
  });

  return { request, accept, remove };
}
