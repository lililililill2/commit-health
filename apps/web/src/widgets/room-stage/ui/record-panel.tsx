'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

import { useAppDevice, useTodayAppMetrics } from '@/entities/app-device';
import { formatSleepGoal, type Profile } from '@/entities/profile';
import { formatSleepDuration } from '@/entities/sleep';
import {
  ConditionForm,
  MeditationPanel,
  StretchingPanel,
  type Meditation,
} from '@/features/record-activity';
import { CaffeineRecordForm } from '@/features/record-caffeine';
import { MealPanel } from '@/features/record-meal';
import { SleepRecordForm } from '@/features/record-sleep';
import { ROOM_ITEMS, type RoomItemKey } from '@/features/room-viewer';
import { cn } from '@/shared/lib';

import { RecentWeek } from './recent-week';

const ICONS: Record<RoomItemKey, string> = {
  sleep: '/room/rec-sleep.svg',
  caffeine: '/room/rec-caffeine.svg',
  condition: '/room/rec-condition.svg',
  meal: '/room/rec-meal.svg',
  stretch: '/room/rec-stretch.svg',
  meditate: '/room/rec-meditate.svg',
  steps: '/room/rec-steps.svg',
};

function subtitle(key: RoomItemKey, goals: Profile['goals']) {
  const object = ROOM_ITEMS[key].object;
  switch (key) {
    case 'sleep':
      return `${object} · 목표 ${formatSleepGoal(goals.sleepGoalMinutes)}`;
    case 'caffeine':
      return `${object} · 하루 한도 ${goals.caffeineLimitMg}mg`;
    case 'stretch':
      return `${object} · 일주일 목표 주 ${goals.stretchingPerWeek}회`;
    case 'meditate':
      return `${object} · 일주일 목표 주 ${goals.meditationPerWeek}회`;
    case 'steps':
      return `${object} · 하루 목표 ${goals.stepsGoal.toLocaleString('ko-KR')}보`;
    case 'meal':
      return `${object} · 끼니마다 먹은 음식을 담아요`;
    case 'condition':
      return `${object} · 오늘 몸 상태를 점수로 남겨요`;
  }
}

const time = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  hour: '2-digit',
  minute: '2-digit',
});

/** Steps come only from the phone app, so this panel shows them without any input. */
function StepsSummary({ userId, goal }: { userId: string; goal: number }) {
  const device = useAppDevice(userId);
  const metrics = useTodayAppMetrics(userId, Boolean(device.data));
  if (device.isPending) return <p role="status">폰 연결을 확인하는 중…</p>;
  if (device.isError)
    return (
      <p role="alert" className="text-[#9a3324]">
        걸음 수를 불러오지 못했어요.
      </p>
    );
  if (!device.data)
    return (
      <div className="space-y-4">
        <p className="text-[15px] leading-relaxed text-[#4a5f69]">
          앱을 설치하고 같은 Google 계정으로 로그인하면 걸음 수와 이동 거리가 자동으로 기록돼요.
        </p>
        <Link
          href="/download"
          className="flex h-14 w-full items-center justify-center rounded-[14px] bg-[#397ea9] font-bold text-white"
        >
          앱 내려받기
        </Link>
      </div>
    );
  const today = metrics.data;
  const steps = today?.steps;
  const reached = steps != null && steps >= goal;
  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2 rounded-xl bg-[#eaf6ef] px-4 py-3 text-sm text-[#2f7d57]">
        <span aria-hidden="true" className="size-2 rounded-full bg-[#2f7d57]" />
        {device.data.name} 연결됨
        {today?.syncedAt && ` · ${time.format(new Date(today.syncedAt))} 동기화`}
      </p>
      <div className="panel-card p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] text-[#55656f]">오늘 걸음</p>
          {reached && (
            <span className="rounded-full bg-[#eaf6ef] px-3 py-1 text-[12px] font-bold text-[#2f7d57]">
              🎉 목표 달성
            </span>
          )}
        </div>
        <p
          className={cn(
            'mt-1 text-[32px] font-bold',
            reached ? 'text-[#2f9d6a]' : 'text-[#397ea9]',
          )}
        >
          {steps == null ? '—' : steps.toLocaleString('ko-KR')}
          <span className="ml-1 text-sm font-medium text-[#55656f]">
            / {goal.toLocaleString('ko-KR')}보
          </span>
        </p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#1f3a52]/10">
          <div
            className={cn(
              'h-full rounded-full motion-safe:transition-[width] motion-safe:duration-700',
              reached ? 'bg-[#2f9d6a]' : 'bg-[#397ea9]',
            )}
            style={{ width: `${Math.min(100, ((steps ?? 0) / goal) * 100)}%` }}
          />
        </div>
      </div>
      <RecentWeek
        userId={userId}
        kind="steps"
        goal={goal}
        format={(value) => `${Math.round(value).toLocaleString('ko-KR')}보`}
      />
      <div className="panel-card p-4">
        <p className="text-[13px] text-[#55656f]">이동 거리</p>
        <p className="mt-1 text-xl font-bold">
          {today?.distanceMeters == null ? '—' : `${(today.distanceMeters / 1_000).toFixed(1)}km`}
        </p>
      </div>
      <p className="text-[13px] text-[#55656f]">
        걸음 수는 직접 입력하지 않아도 앱에서 자동으로 올라와요.
      </p>
    </div>
  );
}

function PanelBody({
  recordKey,
  userId,
  profile,
  meditation,
  onStartMeditation,
}: {
  recordKey: RoomItemKey;
  userId: string;
  profile: Profile;
  meditation: Meditation;
  onStartMeditation: () => void;
}): ReactNode {
  switch (recordKey) {
    case 'sleep':
      return (
        <div className="space-y-4">
          <SleepRecordForm goalMinutes={profile.goals.sleepGoalMinutes} />
          <RecentWeek
            userId={userId}
            kind="sleep"
            goal={profile.goals.sleepGoalMinutes}
            format={(value) => formatSleepDuration(Math.round(value / 15) * 15) || '0분'}
          />
        </div>
      );
    case 'caffeine':
      return <CaffeineRecordForm />;
    case 'meal':
      return <MealPanel />;
    case 'condition':
      return (
        <div className="space-y-4">
          <ConditionForm />
          <RecentWeek
            userId={userId}
            kind="condition"
            max={100}
            format={(value) => `${Math.round(value)}점`}
          />
          {/* The desktop app has no download yet, so the link is shown but does not navigate. */}
          <p className="text-center text-[12px] leading-5 text-[#55656f]">
            데스크톱 앱으로 편리하게 기록하세요 ·{' '}
            <a
              aria-disabled="true"
              title="준비 중이에요"
              className="cursor-not-allowed font-medium text-[#397ea9] underline underline-offset-2"
            >
              앱 내려받기
            </a>
          </p>
        </div>
      );
    case 'stretch':
      return <StretchingPanel />;
    case 'meditate':
      return (
        <div className="space-y-4">
          <MeditationPanel meditation={meditation} onStart={onStartMeditation} />
          <RecentWeek
            userId={userId}
            kind="meditation"
            format={(value) => `${Math.round(value)}회`}
          />
        </div>
      );
    case 'steps':
      return <StepsSummary userId={userId} goal={profile.goals.stepsGoal} />;
  }
}

/** Right-hand record panel opened from a room object; the existing record features live inside. */
export function RecordPanel({
  recordKey,
  userId,
  profile,
  closing,
  panelRef,
  onClose,
  meditation,
  onStartMeditation,
}: {
  recordKey: RoomItemKey;
  userId: string;
  profile: Profile;
  /** True while the panel slides out; the stage removes it when the camera is back. */
  closing: boolean;
  /** The stage slides the panel in step with the camera by setting its transform. */
  panelRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** The room's meditation, which keeps running after this panel closes. */
  meditation: Meditation;
  onStartMeditation: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // preventScroll: focusing the off-screen panel would otherwise scroll the stage and show it at once.
  useEffect(() => heading.current?.focus({ preventScroll: true }), [recordKey]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <aside
      ref={panelRef}
      aria-labelledby="record-panel-title"
      // Starts off-screen; the stage moves it with the camera's focus timeline.
      style={{ transform: 'translateX(calc(100% + 2rem))' }}
      className={cn(
        'absolute top-3 right-3 bottom-3 z-10 flex w-[calc(100%-1.5rem)] flex-col sm:top-6 sm:right-6 sm:bottom-6 sm:w-[min(520px,calc(100%-3rem))] rounded-[28px] border border-white/80 bg-gradient-to-b from-white/70 to-white/85 text-[#1f2d3a] shadow-[-12px_0_48px_rgb(57_126_169/0.2),inset_0_1px_0_rgb(255_255_255/0.95)] backdrop-blur-2xl backdrop-saturate-50 not-supports-[backdrop-filter:blur(1px)]:bg-white/95 not-supports-[backdrop-filter:blur(1px)]:bg-none will-change-transform',
        closing && 'pointer-events-none',
      )}
    >
      <div className="flex items-center gap-3 px-5 pt-6 pb-4 sm:px-8 sm:pt-8 sm:pb-5">
        <span className="rounded-xl bg-white/90 p-2.5 shadow-sm">
          <Image src={ICONS[recordKey]} alt="" width={22} height={22} />
        </span>
        <div className="min-w-0 flex-1">
          <h2
            id="record-panel-title"
            ref={heading}
            tabIndex={-1}
            className="text-xl font-bold outline-none"
          >
            {ROOM_ITEMS[recordKey].title}
          </h2>
          <p className="text-[13px] text-[#55656f]">{subtitle(recordKey, profile.goals)}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="cursor-pointer rounded-lg p-2 hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-[#397ea9]"
        >
          <Image src="/room/close.svg" alt="" width={20} height={20} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-8 sm:pb-8">
        <PanelBody
          recordKey={recordKey}
          userId={userId}
          profile={profile}
          meditation={meditation}
          onStartMeditation={onStartMeditation}
        />
      </div>
    </aside>
  );
}
