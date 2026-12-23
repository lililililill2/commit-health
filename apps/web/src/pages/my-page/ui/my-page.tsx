'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { AGE_GROUP_LABEL, daysTogether, useProfile, type Profile } from '@/entities/profile';
import {
  DAILY_RECORD_KINDS,
  RecordHeatmap,
  isDailyRecordKind,
  useRecordOverview,
  type DailyRecordKind,
  type RecordOverview,
} from '@/entities/record-overview';
import { useSession } from '@/entities/session';
import { formatSleepDuration } from '@/entities/sleep';
import { CharacterButton, GoalChip, NicknameButton } from '@/features/edit-profile';
import { useWallet } from '@/features/shop';
import { cn } from '@/shared/lib';
import { RECORD_META, RecordGraph } from '@/widgets/record-graph';

const surface = 'rounded-[28px] bg-white shadow-[0_8px_24px_rgb(31_51_71/0.06)]';
const ease = 'ease-[cubic-bezier(0.22,1,0.36,1)]';

type Summary = RecordOverview['summary'];

/** One-line summary on each record card; null means nothing recorded in that period. */
const CARD_VALUE: Record<DailyRecordKind, (summary: Summary, profile: Profile) => string | null> = {
  sleep: ({ sleep }) =>
    sleep.averageMinutes === null ? null : `평균 ${formatSleepDuration(sleep.averageMinutes)}`,
  condition: ({ condition }) =>
    condition.averageScore === null ? null : `평균 ${condition.averageScore}점`,
  meal: ({ meal }) =>
    meal.kcalPerDay != null
      ? `하루 ${meal.kcalPerDay.toLocaleString('ko-KR')}kcal`
      : meal.mealsPerDay === null
        ? null
        : `하루 ${meal.mealsPerDay}끼`,
  caffeine: ({ caffeine }) => (caffeine.averageMg === null ? null : `평균 ${caffeine.averageMg}mg`),
  stretching: ({ stretching }, profile) =>
    `이번 주 ${stretching.thisWeek}/${profile.goals.stretchingPerWeek}회`,
  meditation: ({ meditation }) => `이번 달 ${meditation.thisMonthMinutes}분`,
  steps: ({ steps }) =>
    steps.averageSteps === null ? null : `하루 ${steps.averageSteps.toLocaleString('ko-KR')}보`,
};

function ProfileCard({ userId, profile }: { userId: string; profile: Profile }) {
  const wallet = useWallet();
  return (
    <section
      aria-labelledby="my-page-title"
      className={`${surface} flex flex-wrap items-center gap-x-8 gap-y-6 p-5 sm:p-7`}
    >
      <div className="flex min-w-60 items-center gap-5">
        <CharacterButton userId={userId} profile={profile} owned={wallet.data?.owned} />
        <div className="space-y-1">
          <div className="flex items-center gap-1">
            <h1 id="my-page-title" className="text-[22px] font-bold">
              {profile.nickname}
            </h1>
            <NicknameButton userId={userId} profile={profile} />
          </div>
          <p className="text-[13px] text-[#55656f]">
            {AGE_GROUP_LABEL[profile.ageGroup]} · 함께한 지{' '}
            {daysTogether(profile.createdAt, new Date())}일
          </p>
        </div>
      </div>
      <div aria-hidden="true" className="hidden h-24 w-px bg-[#e3ecee] lg:block" />
      <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-4 lg:w-auto lg:min-w-0 lg:flex-1">
        <GoalChip goal="dailyRecordTarget" userId={userId} profile={profile} />
        <GoalChip goal="sleepGoalMinutes" userId={userId} profile={profile} />
        <GoalChip goal="caffeineLimitMg" userId={userId} profile={profile} />
        <GoalChip goal="stretchingPerWeek" userId={userId} profile={profile} />
      </div>
    </section>
  );
}

function HeatmapCard({ userId }: { userId: string }) {
  const overview = useRecordOverview(userId);
  const data = overview.data;
  return (
    <section aria-labelledby="heatmap-title" className={`${surface} p-5 sm:p-7`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 id="heatmap-title" className="text-lg font-bold">
            커밋 기록
          </h2>
          {data && (
            <p className="text-[13px] text-[#55656f]">최근 1년 · {data.recordedDays}일 기록</p>
          )}
        </div>
        {data && data.streak > 0 && (
          <p className="rounded-full bg-[#e3f1f6] px-3 py-1 text-[13px] font-bold text-[#2f6c92]">
            연속 {data.streak}일째 기록 중
          </p>
        )}
      </div>
      <div className="mt-5">
        {data ? (
          <RecordHeatmap
            from={data.from}
            today={data.today}
            days={data.days}
            recordedDays={data.recordedDays}
          />
        ) : overview.isError ? (
          <div role="alert" className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="font-bold">기록을 불러오지 못했어요</p>
            <p className="text-sm text-[#55656f]">인터넷 연결을 확인하고 다시 시도해 주세요.</p>
            <button
              type="button"
              onClick={() => void overview.refetch()}
              className="mt-1 h-10 cursor-pointer rounded-xl bg-[#397ea9] px-5 text-sm font-bold text-white transition hover:bg-[#2f6c92] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
            >
              다시 시도
            </button>
          </div>
        ) : (
          <p role="status" className="py-16 text-center text-sm text-[#55656f]">
            기록을 불러오는 중…
          </p>
        )}
      </div>
    </section>
  );
}

/**
 * A slanted record card. The first and last cards keep a straight outer edge: a straight
 * half is laid over the slanted shape there, so the row reads as one block like the design.
 */
function RecordCard({
  kind,
  value,
  selected,
  position,
  onSelect,
}: {
  kind: DailyRecordKind;
  value: string | null | undefined;
  selected: boolean;
  position: 'first' | 'middle' | 'last';
  onSelect: () => void;
}) {
  const meta = RECORD_META[kind];
  const shape = cn(
    'absolute inset-y-0 rounded-[20px] border transition-[background,border-color,box-shadow] duration-300',
    selected
      ? 'border-transparent bg-[linear-gradient(180deg,#5ba8d0,#3a7fab)]'
      : 'border-[#d5e8ee] bg-[linear-gradient(180deg,#fbfdfe,#e4f2f7)] group-hover:border-white group-hover:bg-[linear-gradient(180deg,#ffffff,#ecf6fa)]',
  );
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'group relative flex h-[184px] w-full cursor-pointer flex-col px-5 pt-7 pb-5 text-left transition-transform duration-300 lg:h-[228px] lg:px-6 lg:pt-8 lg:pb-6',
        ease,
        selected ? '-translate-y-1' : 'hover:-translate-y-1.5',
        'focus-visible:outline-none [&:focus-visible>span:first-child]:ring-2 [&:focus-visible>span:first-child]:ring-[#397ea9]',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          shape,
          '-skew-x-6',
          position === 'first'
            ? 'right-0 left-[30%]'
            : position === 'last'
              ? 'right-[30%] left-0'
              : 'inset-x-0',
          selected
            ? 'shadow-[0_14px_28px_rgb(58_127_171/0.35)]'
            : 'shadow-[0_6px_16px_rgb(31_51_71/0.06)] group-hover:shadow-[0_14px_28px_rgb(31_51_71/0.12)]',
        )}
      />
      {position !== 'middle' && (
        <span
          aria-hidden="true"
          className={cn(
            shape,
            'w-[60%]',
            position === 'first'
              ? 'left-0 rounded-r-none border-r-0'
              : 'right-0 rounded-l-none border-l-0',
          )}
        />
      )}
      <span
        className={cn(
          'relative grid size-9 place-items-center rounded-xl transition-colors duration-300',
          selected ? 'bg-white/90' : 'bg-transparent',
        )}
      >
        <Image src={meta.icon} alt="" width={24} height={24} />
      </span>
      <span
        className={cn(
          'relative mt-4 text-lg font-bold transition-colors duration-300',
          selected ? 'text-white' : 'text-[#1b2a31]',
        )}
      >
        {meta.title}
      </span>
      <span
        className={cn(
          'relative mt-1 text-[13px] transition-colors duration-300',
          selected ? 'text-white/85' : 'text-[#55656f]',
        )}
      >
        {value === undefined ? '—' : (value ?? '기록 없음')}
      </span>
      <span
        className={cn(
          'relative mt-auto flex items-center gap-1 text-xs font-bold transition-colors duration-300',
          selected ? 'text-white' : 'text-[#2f6c92]',
        )}
      >
        그래프 보기
        <span
          aria-hidden="true"
          className={cn('transition-transform duration-300 group-hover:translate-x-1', ease)}
        >
          →
        </span>
      </span>
    </button>
  );
}

/**
 * My page. Picking a record card folds the profile and heatmap away upward and the record's
 * graph rises underneath the cards; `?view=<record>` keeps the choice in the URL.
 */
export function MyPage() {
  const userId = useSession().data?.user.id;
  const profile = useProfile(userId);
  const overview = useRecordOverview(userId);
  const router = useRouter();
  const pathname = usePathname() ?? '/records';
  const view = useSearchParams()?.get('view');
  const selected = isDailyRecordKind(view) ? view : null;
  const open = (kind: DailyRecordKind | null) => {
    router.push(kind ? `${pathname}?view=${kind}` : pathname, { scroll: false });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <main className="mx-auto w-full max-w-[1120px] pb-10">
      {selected ? (
        <button
          type="button"
          onClick={() => open(null)}
          className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full bg-white px-5 text-sm font-medium shadow-[0_4px_14px_rgb(31_51_71/0.08)] transition hover:-translate-x-0.5 hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
        >
          <span aria-hidden="true">‹</span> 마이페이지
        </button>
      ) : (
        <Link
          href="/"
          className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-5 text-sm font-medium shadow-[0_4px_14px_rgb(31_51_71/0.08)] transition hover:-translate-x-0.5 hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
        >
          <span aria-hidden="true">‹</span> 방으로
        </Link>
      )}
      {!userId || profile.isPending ? (
        <p role="status" className="py-20 text-center text-sm text-[#55656f]">
          마이페이지를 불러오는 중…
        </p>
      ) : profile.isError ? (
        <div role="alert" className={`${surface} mt-6 space-y-3 p-10 text-center`}>
          <p className="font-bold">마이페이지를 불러오지 못했어요</p>
          <button
            type="button"
            onClick={() => void profile.refetch()}
            className="h-10 cursor-pointer rounded-xl bg-[#397ea9] px-5 text-sm font-bold text-white transition hover:bg-[#2f6c92]"
          >
            다시 시도
          </button>
        </div>
      ) : !profile.data ? (
        <div className={`${surface} mt-6 space-y-3 p-10 text-center`}>
          <p className="font-bold">아직 내 방이 없어요</p>
          <Link href="/" className="text-sm font-bold text-[#397ea9] underline">
            처음 설정하러 가기
          </Link>
        </div>
      ) : (
        <>
          {/* Folds up (height, fade and a lift) while a graph is open. */}
          <div
            inert={Boolean(selected)}
            className={cn(
              'grid transition-all duration-500',
              ease,
              selected ? 'grid-rows-[0fr] -translate-y-6 opacity-0' : 'grid-rows-[1fr]',
            )}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="space-y-6 pt-6">
                <ProfileCard userId={userId} profile={profile.data} />
                <HeatmapCard userId={userId} />
                <h2 className="pt-2 text-lg font-bold">상세 기록</h2>
              </div>
            </div>
          </div>
          {/* Narrow screens scroll the cards sideways; the page padding is bled so they reach the edge. */}
          <ul className="-mx-6 mt-2 flex snap-x scroll-px-6 gap-3 overflow-x-auto px-6 pt-2 pb-4 [scrollbar-width:none] lg:mx-0 lg:grid lg:grid-cols-7 lg:overflow-visible lg:px-0 lg:pb-0">
            {DAILY_RECORD_KINDS.map((kind, index) => (
              <li key={kind} className="w-[150px] shrink-0 snap-start lg:w-auto">
                <RecordCard
                  kind={kind}
                  value={
                    overview.data
                      ? CARD_VALUE[kind](overview.data.summary, profile.data!)
                      : undefined
                  }
                  selected={selected === kind}
                  position={
                    index === 0
                      ? 'first'
                      : index === DAILY_RECORD_KINDS.length - 1
                        ? 'last'
                        : 'middle'
                  }
                  onSelect={() => open(kind)}
                />
              </li>
            ))}
          </ul>
          {selected && (
            // Keyed by record so switching cards replays the rise and the chart animations.
            <div
              key={selected}
              className="mt-4 animate-graph-rise lg:mt-6 motion-reduce:animate-none"
            >
              <RecordGraph
                kind={selected}
                userId={userId}
                goals={profile.data.goals}
                ageGroup={profile.data.ageGroup}
              />
            </div>
          )}
        </>
      )}
    </main>
  );
}
