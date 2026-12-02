'use client';

import Link from 'next/link';

import { useAppDevice, useTodayAppMetrics } from '@/entities/app-device';
import { useSession } from '@/entities/session';

const time = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  hour: '2-digit',
  minute: '2-digit',
});

function Metrics({ steps, km }: { steps: string; km: string }) {
  return (
    <>
      <div>
        <dt className="text-base font-medium">걸음 수</dt>
        <dd className="mt-4 text-3xl font-medium">
          {steps} <span className="text-sm font-normal">걸음</span>
        </dd>
      </div>
      <div>
        <dt className="text-base font-medium">이동 거리</dt>
        <dd className="mt-4 text-3xl font-medium">
          {km} <span className="text-sm font-normal">km</span>
        </dd>
      </div>
    </>
  );
}

export function AppActivitySummary() {
  const session = useSession();
  const userId = session.data?.user.id;
  const device = useAppDevice(userId);
  const linked = Boolean(device.data);
  const metrics = useTodayAppMetrics(userId, linked);
  const today = metrics.data;
  const failed = (device.isError && device.data === undefined) || (metrics.isError && !today);

  if (linked && !failed) {
    return (
      <section
        aria-labelledby="app-activity-heading"
        aria-busy={!today}
        className="mt-8 rounded-xl border border-[#d9e3e6] bg-[#f2f6f5] p-6"
      >
        <h2 id="app-activity-heading" className="sr-only">
          오늘 걸음 수와 이동 거리
        </h2>
        <dl className="grid gap-6 sm:grid-cols-2">
          <Metrics
            steps={today?.steps == null ? '—' : today.steps.toLocaleString('ko-KR')}
            km={today?.distanceMeters == null ? '—' : (today.distanceMeters / 1_000).toFixed(1)}
          />
        </dl>
        <p className="mt-6 text-sm text-[#4a5f69]">
          {today?.syncedAt
            ? `${time.format(new Date(today.syncedAt))}에 폰에서 동기화했어요.`
            : today
              ? '오늘은 아직 폰에서 받은 기록이 없어요. 앱을 열면 동기화돼요.'
              : '기록을 불러오는 중…'}
        </p>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="app-activity-heading"
      className="relative mt-8 overflow-hidden rounded-xl border border-[#d9e3e6] bg-[#f2f6f5]"
    >
      <h2 id="app-activity-heading" className="sr-only">
        걸음 수와 이동 거리
      </h2>
      <dl
        aria-hidden="true"
        className="grid min-h-60 gap-6 p-6 opacity-70 blur-[1px] select-none sm:min-h-52 sm:grid-cols-2"
      >
        <Metrics steps="—" km="—" />
      </dl>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-white/60 p-6 text-center">
        {failed ? (
          <p role="alert" className="text-sm font-medium sm:text-base">
            걸음 수를 불러오지 못했어요.{' '}
            <button
              type="button"
              onClick={() => void (device.isError ? device.refetch() : metrics.refetch())}
              className="underline"
            >
              다시 시도
            </button>
          </p>
        ) : device.isPending ? (
          <p role="status" className="text-sm text-[#4a5f69]">
            폰 연결을 확인하는 중…
          </p>
        ) : (
          <>
            <p className="text-sm font-medium sm:text-base">
              앱을 설치하고 같은 Google 계정으로 로그인하면 걸음 수가 보여요.
            </p>
            <Link
              href="/download"
              className="inline-flex min-h-11 items-center rounded-lg bg-[#397ea9] px-6 py-2.5 text-sm font-medium text-[#1b2a31] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
            >
              앱 연결하기
            </Link>
          </>
        )}
      </div>
    </section>
  );
}
