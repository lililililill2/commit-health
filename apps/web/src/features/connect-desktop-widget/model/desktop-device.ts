'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { csrfHeaders } from '@/entities/session';
import { apiClient } from '@/shared/api';

export interface DesktopDevice {
  name: string;
  connectedAt: string;
  lastSeenAt: string;
}

export interface PairingCode {
  code: string;
  expiresAt: string;
}

const desktopDeviceKey = (userId: string | undefined) => ['desktop-device', userId] as const;

export function useDesktopDevice(userId: string | undefined) {
  return useQuery({
    queryKey: desktopDeviceKey(userId),
    enabled: Boolean(userId),
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ device: DesktopDevice | null }>('desktop/device', { signal })).data
        .device,
    retry: false,
  });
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

export function useDisconnectDesktop(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      apiClient.delete('desktop/device', { headers: await csrfHeaders(userId) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: desktopDeviceKey(userId) }),
  });
}
