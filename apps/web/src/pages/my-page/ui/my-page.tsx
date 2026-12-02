'use client';

import Image from 'next/image';
import Link from 'next/link';

import {
  AGE_GROUP_LABEL,
  AvatarPreview,
  daysTogether,
  useProfile,
  type Profile,
} from '@/entities/profile';
import { RecordHeatmap, useRecordOverview, type RecordOverview } from '@/entities/record-overview';
import { useSession } from '@/entities/session';
import { formatSleepDuration } from '@/entities/sleep';
import { GoalChip, NicknameButton } from '@/features/edit-profile';

const surface = 'rounded-[28px] bg-white shadow-[0_8px_24px_rgb(31_51_71/0.06)]';

type Summary = RecordOverview['summary'];

const SUMMARY_CARDS: {
  key: string;
  title: string;
  icon: string;
  value: (summary: Summary, profile: Profile) => string | null;
  caption: string;
}[] = [
  {
    key: 'sleep',
    title: '수면',
    icon: '/room/rec-sleep.svg',
    value: ({ sleep }) =>
      sleep.averageMinutes === null ? null : `평균 ${formatSleepDuration(sleep.averageMinutes)}`,
    caption: '최근 7일',
  },
  {
    key: 'condition',
    title: '컨디션',
    icon: '/room/rec-condition.svg',
    value: ({ condition }) =>
      condition.averageScore === null ? null : `평균 ${condition.averageScore}점`,
    caption: '최근 7일',
  },
  {
    key: 'meal',
    title: '식사',
    icon: '/room/rec-meal.svg',
    value: ({ meal }) => (meal.mealsPerDay === null ? null : `하루 ${meal.mealsPerDay}끼`),
    caption: '최근 7일 · 간식 빼고',
  },
  {
    key: 'caffeine',
    title: '카페인',
    icon: '/room/rec-caffeine.svg',
    value: ({ caffeine }) => (caffeine.averageMg === null ? null : `평균 ${caffeine.averageMg}mg`),
    caption: '최근 7일',
  },
  {
    key: 'stretching',
    title: '스트레칭',
    icon: '/room/rec-stretch.svg',
    value: ({ stretching }, profile) =>
      `이번 주 ${stretching.thisWeek}/${profile.goals.stretchingPerWeek}회`,
    caption: '월요일부터',
  },
  {
    key: 'meditation',
    title: '명상',
    icon: '/room/rec-meditate.svg',
    value: ({ meditation }) => `이번 달 ${meditation.thisMonthMinutes}분`,
    caption: '1일부터',
  },
  {
    key: 'steps',
    title: '걸음 수',
    icon: '/room/rec-steps.svg',
    value: ({ steps }) =>
      steps.averageSteps === null ? null : `하루 ${steps.averageSteps.toLocaleString('ko-KR')}보`,
    caption: '최근 7일 · 폰 앱',
  },
];

function ProfileCard({ userId, profile }: { userId: string; profile: Profile }) {
  return (
    <section
      aria-labelledby="my-page-title"
      className={`${surface} flex flex-wrap items-center gap-x-8 gap-y-6 p-7`}
    >
      <div className="flex min-w-60 items-center gap-5">
        <div className="size-[84px] shrink-0 overflow-hidden rounded-full bg-[#d4e8ed]">
          <AvatarPreview avatar={profile.avatar} label={`${profile.nickname}님의 캐릭터`} />
        </div>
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
      <div className="grid min-w-0 flex-1 grid-cols-2 gap-3 md:grid-cols-4">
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
    <section aria-labelledby="heatmap-title" className={`${surface} p-7`}>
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
              className="mt-1 h-10 cursor-pointer rounded-xl bg-[#397ea9] px-5 text-sm font-bold text-white hover:bg-[#2f6c92] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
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

function SummaryCards({ userId, profile }: { userId: string; profile: Profile }) {
  const summary = useRecordOverview(userId).data?.summary;
  return (
    <section aria-labelledby="summary-title" className="space-y-4">
      <h2 id="summary-title" className="text-lg font-bold">
        상세 기록
      </h2>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {SUMMARY_CARDS.map((card) => {
          const value = summary ? card.value(summary, profile) : undefined;
          return (
            <li
              key={card.key}
              className="flex min-h-44 flex-col rounded-[22px] border border-white bg-[linear-gradient(160deg,#ffffff,#eef6f9)] p-5 shadow-[0_8px_24px_rgb(31_51_71/0.06)]"
            >
              <Image src={card.icon} alt="" width={24} height={24} />
              <h3 className="mt-4 text-[17px] font-bold">{card.title}</h3>
              <p className="mt-1 text-sm text-[#2f4350]">
                {value === undefined ? '—' : (value ?? '기록 없음')}
              </p>
              <p className="mt-auto pt-4 text-xs text-[#6d828b]">{card.caption}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** My page: profile and goals, a year of records as a heatmap, and per-record summaries. */
export function MyPage() {
  const userId = useSession().data?.user.id;
  const profile = useProfile(userId);

  return (
    <main className="mx-auto w-full max-w-[1120px] space-y-6 pb-10">
      <Link
        href="/"
        className="inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-5 text-sm font-medium shadow-[0_4px_14px_rgb(31_51_71/0.08)] hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
      >
        <span aria-hidden="true">‹</span> 방으로
      </Link>
      {!userId || profile.isPending ? (
        <p role="status" className="py-20 text-center text-sm text-[#55656f]">
          마이페이지를 불러오는 중…
        </p>
      ) : profile.isError ? (
        <div role="alert" className={`${surface} space-y-3 p-10 text-center`}>
          <p className="font-bold">마이페이지를 불러오지 못했어요</p>
          <button
            type="button"
            onClick={() => void profile.refetch()}
            className="h-10 cursor-pointer rounded-xl bg-[#397ea9] px-5 text-sm font-bold text-white hover:bg-[#2f6c92]"
          >
            다시 시도
          </button>
        </div>
      ) : !profile.data ? (
        <div className={`${surface} space-y-3 p-10 text-center`}>
          <p className="font-bold">아직 내 방이 없어요</p>
          <Link href="/" className="text-sm font-bold text-[#397ea9] underline">
            처음 설정하러 가기
          </Link>
        </div>
      ) : (
        <>
          <ProfileCard userId={userId} profile={profile.data} />
          <HeatmapCard userId={userId} />
          <SummaryCards userId={userId} profile={profile.data} />
        </>
      )}
    </main>
  );
}
