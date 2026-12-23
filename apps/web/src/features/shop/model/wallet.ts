'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useEffect } from 'react';

import { characterItem, profileKey } from '@/entities/profile';
import { changeDesigns } from '@/entities/room-design';
import { csrfHeaders, useSession } from '@/entities/session';
import { apiClient, onSaved } from '@/shared/api';

export interface Wallet {
  balance: number;
  earned: number;
  spent: number;
  today: {
    records: number;
    target: number;
    coins: number;
    bonus: boolean;
    steps: number;
    stepCoins: number;
    /** Coins for hearing the character's look back were already given today. */
    retrospective: boolean;
  };
  rule: {
    perRecord: number;
    goalBonus: number;
    steps: readonly { steps: number; coins: number }[];
    gift: number;
    retrospective: number;
  };
  /** Item ids owned, packages already opened into their contents. */
  owned: string[];
  /** Designs now on the room, one per part; missing from a server older than room designs. */
  equipped?: string[];
}

export const walletKey = (userId: string | undefined) => ['shop', 'wallet', userId] as const;

/** Coins earned from records minus purchases; the server works it out from the records. */
export function useWallet() {
  const userId = useSession().data?.user.id;
  const queryClient = useQueryClient();
  // Any save in the room (a record, a meal, a finished session) can earn coins, so recount
  // right after one succeeds instead of waiting for the next poll.
  useEffect(
    () => onSaved(() => void queryClient.invalidateQueries({ queryKey: walletKey(userId) })),
    [queryClient, userId],
  );
  return useQuery({
    queryKey: walletKey(userId),
    enabled: Boolean(userId),
    staleTime: 0,
    // Records saved elsewhere in the room add coins; this keeps the count fresh.
    refetchInterval: 30_000,
    queryFn: async ({ signal }) => (await apiClient.get<Wallet>('shop/wallet', { signal })).data,
  });
}

/** Stores the new wallet; a head prop also changed the character, so that is read again. */
function useStoreWallet(userId: string | undefined) {
  const queryClient = useQueryClient();
  return async (wallet: Wallet, itemId: string) => {
    queryClient.setQueryData(walletKey(userId), wallet);
    if (characterItem(itemId))
      await queryClient.invalidateQueries({ queryKey: profileKey(userId) });
  };
}

export function usePurchase() {
  const userId = useSession().data?.user.id;
  const queryClient = useQueryClient();
  const store = useStoreWallet(userId);
  return useMutation({
    mutationFn: async (itemId: string) =>
      (
        await apiClient.post<Wallet>(
          'shop/purchases',
          { itemId },
          { headers: await csrfHeaders(userId) },
        )
      ).data,
    onSuccess: store,
    onError: () => queryClient.invalidateQueries({ queryKey: walletKey(userId) }),
  });
}

/** Puts an owned design on the room, or a head prop on the character, or takes it off. */
export function useEquip() {
  const userId = useSession().data?.user.id;
  const queryClient = useQueryClient();
  const store = useStoreWallet(userId);
  return useMutation({
    mutationFn: async (input: { itemId: string; on: boolean }) =>
      (await apiClient.put<Wallet>('shop/room', input, { headers: await csrfHeaders(userId) }))
        .data,
    // The room changes at once instead of after the server's answer.
    onMutate: async ({ itemId, on }) => {
      await queryClient.cancelQueries({ queryKey: walletKey(userId) });
      const before = queryClient.getQueryData<Wallet>(walletKey(userId));
      if (before)
        queryClient.setQueryData<Wallet>(walletKey(userId), {
          ...before,
          equipped: changeDesigns(before.equipped ?? [], itemId, on),
        });
      return before;
    },
    onSuccess: (wallet, { itemId }) => store(wallet, itemId),
    onError: (_error, _input, before) => {
      queryClient.setQueryData(walletKey(userId), before);
      return queryClient.invalidateQueries({ queryKey: walletKey(userId) });
    },
  });
}

/** The server's reason for a refused purchase, or a general one. */
export function purchaseError(error: unknown) {
  if (isAxiosError(error) && [400, 403, 404, 409].includes(error.response?.status ?? 0)) {
    const message: unknown = error.response?.data?.message;
    if (typeof message === 'string') return message;
  }
  return '처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.';
}
