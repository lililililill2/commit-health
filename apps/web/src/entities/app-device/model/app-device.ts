'use client';

import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/shared/api';
import { refetchUntilDayEnds } from '@/shared/lib';

/** Always points to the newest APK on GitHub Releases, so links and the QR never change. */
export const APP_DOWNLOAD_URL =
  'https://github.com/lililililill2/commit-health/releases/latest/download/commit-health.apk';

export interface AppDevice {
  name: string;
  connectedOn: string;
  lastSeenAt: string;
}

export interface TodayAppMetrics {
  recordDate: string;
  dayEndsAt: string;
  /** null means the phone has not sent data for today, which differs from 0. */
  steps: number | null;
  distanceMeters: number | null;
  syncedAt: string | null;
}

export const appDeviceKey = (userId: string | undefined) => ['app-device', userId] as const;

export function useAppDevice(userId: string | undefined) {
  return useQuery({
    queryKey: [...appDeviceKey(userId), 'device'],
    enabled: Boolean(userId),
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ device: AppDevice | null }>('app/device', { signal })).data.device,
    retry: false,
  });
}

export function useTodayAppMetrics(userId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: [...appDeviceKey(userId), 'today'],
    enabled: Boolean(userId) && enabled,
    queryFn: async ({ signal }) =>
      (await apiClient.get<TodayAppMetrics>('app/metrics/today', { signal })).data,
    staleTime: 0,
    retry: false,
    refetchInterval: ({ state }) => refetchUntilDayEnds(state.data?.dayEndsAt),
  });
}
