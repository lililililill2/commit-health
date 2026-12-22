'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { csrfHeaders, useSession } from '@/entities/session';
import { apiClient } from '@/shared/api';

import { walletKey, type Wallet } from './wallet';

export interface Gift {
  id: string;
  from: string;
  message: string;
  coins: number;
  sentAt: string;
}

export const giftsKey = (userId: string | undefined) => ['shop', 'gifts', userId] as const;

/** Unopened reminders from friends, checked now and then while the room is open. */
export function useGifts() {
  const userId = useSession().data?.user.id;
  return useQuery({
    queryKey: giftsKey(userId),
    enabled: Boolean(userId),
    refetchInterval: 60_000,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ inbox: Gift[]; remainingToday: number }>('shop/gifts', { signal }))
        .data,
  });
}

/** Opens a reminder: its coins join the wallet and it leaves the inbox. */
export function useClaimGift() {
  const userId = useSession().data?.user.id;
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      (
        await apiClient.post<Wallet>(
          `shop/gifts/${id}/claim`,
          {},
          { headers: await csrfHeaders(userId) },
        )
      ).data,
    onSuccess: (wallet) => queryClient.setQueryData(walletKey(userId), wallet),
    onSettled: () => queryClient.invalidateQueries({ queryKey: giftsKey(userId) }),
  });
}
