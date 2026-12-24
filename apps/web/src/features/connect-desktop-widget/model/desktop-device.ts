'use client';

import { useMutation } from '@tanstack/react-query';

import { csrfHeaders } from '@/entities/session';
import { apiClient } from '@/shared/api';

export interface PairingCode {
  code: string;
  expiresAt: string;
}

/** Issues a one-time code; with a challenge it only pairs the widget holding the verifier. */
export function usePairingCode(userId: string | undefined) {
  return useMutation({
    mutationFn: async (challenge?: string) =>
      (
        await apiClient.post<PairingCode>('desktop/pairing-code', challenge ? { challenge } : {}, {
          headers: await csrfHeaders(userId),
        })
      ).data,
  });
}
