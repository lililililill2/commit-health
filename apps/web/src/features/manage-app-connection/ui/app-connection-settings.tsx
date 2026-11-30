'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';

import { appDeviceKey, useAppDevice } from '@/entities/app-device';
import { csrfHeaders, useSession } from '@/entities/session';
import { apiClient } from '@/shared/api';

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

  return (
    <section aria-labelledby="app-connection-heading" className="mb-8 space-y-3">
      <h2 id="app-connection-heading" className="text-sm font-medium text-white/70">
        폰 연결
      </h2>
      {device.isPending ? (
        <p role="status" className="text-sm text-white/60">
          연결 상태를 확인하는 중…
        </p>
      ) : device.isError ? (
        <p role="alert" className="text-sm text-red-300">
          연결 상태를 불러오지 못했어요.{' '}
          <button type="button" onClick={() => void device.refetch()} className="underline">
            다시 시도
          </button>
        </p>
      ) : device.data ? (
        <>
          <dl className="space-y-1 text-sm">
            <div className="flex gap-2">
              <dt className="text-white/60">기기</dt>
              <dd className="wrap-anywhere">{device.data.name}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-white/60">연결한 날</dt>
              <dd>{device.data.connectedOn}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="text-white/60">마지막 동기화</dt>
              <dd>{dateTime.format(new Date(device.data.lastSeenAt))}</dd>
            </div>
          </dl>
          <button
            type="button"
            onClick={confirmDisconnect}
            disabled={disconnect.isPending}
            className="min-h-12 w-full rounded-lg border border-white/30 px-5 py-3 text-sm font-medium hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:opacity-50"
          >
            {disconnect.isPending ? '해제 중…' : '연결 해제'}
          </button>
          {disconnect.isError && (
            <p role="alert" className="text-sm text-red-300">
              연결을 해제하지 못했어요. 다시 시도해 주세요.
            </p>
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-white/60">
            연결된 폰이 없어요. 앱을 설치하고 같은 Google 계정으로 로그인하면 연결돼요.
          </p>
          <Link
            href="/download"
            className="flex min-h-12 w-full items-center justify-center rounded-lg bg-[#7db8ff] px-5 py-3 text-sm font-medium text-[#111113] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7db8ff]"
          >
            앱 내려받기
          </Link>
        </>
      )}
    </section>
  );
}
