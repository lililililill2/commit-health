'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';

import { appDeviceKey, useAppDevice } from '@/entities/app-device';
import { csrfHeaders, useSession } from '@/entities/session';
import { apiClient } from '@/shared/api';
import { SettingRow, settingActionClass } from '@/shared/ui';

const ICON = '/room/rec-steps.svg';

const dateTime = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function AppConnectionSettings() {
  const session = useSession();
  const userId = session.data?.user.id;
  const device = useAppDevice(userId);
  const queryClient = useQueryClient();
  const disconnect = useMutation({
    mutationFn: async (owner: string) =>
      apiClient.delete('app/device', { headers: await csrfHeaders(owner) }),
    onSuccess: (_, owner) => queryClient.invalidateQueries({ queryKey: appDeviceKey(owner) }),
  });

  function confirmDisconnect() {
    if (!userId || disconnect.isPending) return;
    if (!window.confirm('폰 연결을 해제할까요? 이미 올린 걸음 수 기록은 남아 있어요.')) return;
    disconnect.mutate(userId);
  }

  if (device.isPending)
    return (
      <SettingRow icon={ICON} title="폰 연결">
        <p role="status">연결 상태를 확인하는 중…</p>
      </SettingRow>
    );
  if (device.isError)
    return (
      <SettingRow
        icon={ICON}
        title="폰 연결"
        action={
          <button
            type="button"
            onClick={() => void device.refetch()}
            className={settingActionClass}
          >
            다시 시도
          </button>
        }
      >
        <p role="alert" className="text-[#9a3324]">
          연결 상태를 불러오지 못했어요.
        </p>
      </SettingRow>
    );
  if (!device.data)
    return (
      <SettingRow
        icon={ICON}
        title="연결된 폰이 없어요"
        action={
          <Link href="/download" className={settingActionClass}>
            앱 내려받기
          </Link>
        }
      >
        앱을 설치하고 같은 Google 계정으로 로그인하면 걸음 수가 자동으로 기록돼요.
      </SettingRow>
    );
  return (
    <SettingRow
      icon={ICON}
      title={device.data.name}
      action={
        <button
          type="button"
          onClick={confirmDisconnect}
          disabled={disconnect.isPending}
          className={settingActionClass}
        >
          {disconnect.isPending ? '해제 중…' : '연결 해제'}
        </button>
      }
    >
      <p>
        {device.data.connectedOn} 연결 · 마지막 동기화{' '}
        {dateTime.format(new Date(device.data.lastSeenAt))}
      </p>
      {disconnect.isError && (
        <p role="alert" className="text-[#9a3324]">
          연결을 해제하지 못했어요. 다시 시도해 주세요.
        </p>
      )}
    </SettingRow>
  );
}
