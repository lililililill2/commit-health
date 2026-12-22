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

  // A reminder: the friend gets coins from the system, the sender keeps theirs.
  const gift = useMutation({
    mutationFn: async ({ userId, id, message }: Owned & { id: string; message: string }) =>
      apiClient.post(
        'shop/gifts',
        { friendId: id, message },
        { headers: await csrfHeaders(userId) },
      ),
    onSettled: async (_, __, variables) => {
      await refresh(_, __, variables);
      await queryClient.invalidateQueries({ queryKey: ['shop', 'gifts', variables.userId] });
    },
  });

  return { request, accept, remove, gift };
}
