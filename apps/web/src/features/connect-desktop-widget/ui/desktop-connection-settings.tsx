'use client';

import { useSession } from '@/entities/session';

import { useDesktopDevice, useDisconnectDesktop, usePairingCode } from '../model/desktop-device';

const dateTime = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const clock = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  hour: '2-digit',
  minute: '2-digit',
});

const outlineButton =
  'min-h-12 w-full cursor-pointer rounded-lg border border-[#d9e3e6] px-5 py-3 text-sm font-medium hover:bg-[#e8f0f2] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-50';

export function DesktopConnectionSettings() {
  const session = useSession();
  const userId = session.data?.user.id;
  const device = useDesktopDevice(userId);
  const pairing = usePairingCode(userId);
  const disconnect = useDisconnectDesktop(userId);

  function confirmDisconnect() {
    if (disconnect.isPending) return;
    if (!window.confirm('위젯 연결을 해제할까요? 이미 남긴 컨디션 기록은 그대로 있어요.')) return;
    disconnect.mutate();
  }

  return (
    <section aria-labelledby="desktop-connection-heading" className="mb-8 space-y-3">
      <h2 id="desktop-connection-heading" className="text-sm font-medium text-[#4a5f69]">
        데스크톱 위젯 연결
      </h2>
      {device.isPending ? (
        <p role="status" className="text-sm text-[#4a5f69]">
          연결 상태를 확인하는 중…
        </p>
      ) : device.isError ? (
        <p role="alert" className="text-sm text-[#9a3324]">
          연결 상태를 불러오지 못했어요.{' '}
          <button type="button" onClick={() => void device.refetch()} className="underline">
            다시 시도
          </button>
        </p>
      ) : device.data ? (
        <dl className="space-y-1 text-sm">
          <div className="flex gap-2">
            <dt className="text-[#4a5f69]">기기</dt>
            <dd className="wrap-anywhere">{device.data.name}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-[#4a5f69]">마지막 사용</dt>
            <dd>{dateTime.format(new Date(device.data.lastSeenAt))}</dd>
          </div>
        </dl>
      ) : (
        <p className="text-sm text-[#4a5f69]">
          연결된 위젯이 없어요. 위젯에서 브라우저로 로그인하거나 아래 코드를 입력하면 연결돼요.
        </p>
      )}

      {pairing.data ? (
        <div className="rounded-lg border border-[#397ea9]/30 bg-[#397ea9]/5 p-4 text-center">
          <p className="text-[13px] text-[#4a5f69]">위젯에 이 코드를 입력하세요</p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-[0.15em] text-[#1f5577]">
            {pairing.data.code}
          </p>
          <p className="mt-1 text-[12px] text-[#55656f]">
            {clock.format(new Date(pairing.data.expiresAt))}까지 한 번만 쓸 수 있어요
          </p>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => pairing.mutate(undefined)}
          disabled={pairing.isPending || !userId}
          className={outlineButton}
        >
          {pairing.isPending ? '코드 만드는 중…' : '연결 코드 받기'}
        </button>
      )}
      {pairing.isError && (
        <p role="alert" className="text-sm text-[#9a3324]">
          코드를 만들지 못했어요. 다시 시도해 주세요.
        </p>
      )}

      {device.data && (
        <>
          <button
            type="button"
            onClick={confirmDisconnect}
            disabled={disconnect.isPending}
            className={outlineButton}
          >
            {disconnect.isPending ? '해제 중…' : '연결 해제'}
          </button>
          {disconnect.isError && (
            <p role="alert" className="text-sm text-[#9a3324]">
              연결을 해제하지 못했어요. 다시 시도해 주세요.
            </p>
          )}
        </>
      )}
    </section>
  );
}
