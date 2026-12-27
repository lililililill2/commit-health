'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { AGE_GROUP_LABEL, daysTogether, useProfile } from '@/entities/profile';
import { useSession } from '@/entities/session';
import { LogoutButton } from '@/features/auth';
import { DeleteAccountSection } from '@/features/delete-account';
import {
  CharacterButton,
  GoalChip,
  NicknameButton,
  VillageVisibilitySwitch,
} from '@/features/edit-profile';
import { AppConnectionSettings } from '@/features/manage-app-connection';
import { ReplayOnboardingLink } from '@/features/onboarding';
import { ResetTodayRecords } from '@/features/reset-today-records';
import { ReplayTutorialButton } from '@/features/room-tutorial';
import { PageSheet } from '@/shared/ui';

const surface = 'rounded-[28px] bg-white p-7 shadow-[0_8px_24px_rgb(31_51_71/0.06)]';

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={surface}>
      <h2 className="mb-5 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

export function SettingsPage() {
  const userId = useSession().data?.user.id;
  const profile = useProfile(userId).data;

  return (
    <main className="relative isolate mx-auto w-full max-w-[1120px] pb-10">
      <PageSheet />
      <Link
        href="/"
        className="flex min-h-11 w-fit items-center gap-2 rounded-full bg-white py-2.5 pr-4 pl-3 text-sm font-medium shadow-[0_8px_12px_rgb(31_51_71/0.08)] transition-colors hover:bg-[#f5f9fa] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
      >
        <Image src="/friends/back.svg" alt="" width={18} height={18} />
        방으로
      </Link>
      <h1 className="mt-6 text-2xl font-bold">설정</h1>
      <div className="mt-6 grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <section
          aria-label="내 프로필"
          className={`${surface} flex flex-col items-center text-center`}
        >
          {userId && profile && (
            <div className="my-auto flex flex-col items-center py-6">
              <CharacterButton userId={userId} profile={profile} className="size-52" />
              {/* The pencil hangs beside the name, so the longest name stays centred on one line. */}
              <div className="relative mt-6">
                <p className="text-[22px] font-bold whitespace-nowrap">{profile.nickname}</p>
                <div className="absolute top-1/2 left-full ml-0.5 flex -translate-y-1/2">
                  <NicknameButton userId={userId} profile={profile} />
                </div>
              </div>
              <p className="mt-1 text-[13px] text-[#55656f]">
                {AGE_GROUP_LABEL[profile.ageGroup]} · 함께한 지{' '}
                {daysTogether(profile.createdAt, new Date())}일
              </p>
            </div>
          )}
          <div className="mt-auto w-full">
            <LogoutButton />
          </div>
        </section>
        <div className="space-y-6">
          {userId && profile && (
            <Card title="내 목표">
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <GoalChip goal="dailyRecordTarget" userId={userId} profile={profile} />
                <GoalChip goal="sleepGoalMinutes" userId={userId} profile={profile} />
                <GoalChip goal="caffeineLimitMg" userId={userId} profile={profile} />
                <GoalChip goal="stretchingPerWeek" userId={userId} profile={profile} />
              </div>
            </Card>
          )}
          <Card title="폰 연결">
            <AppConnectionSettings />
          </Card>
          {userId && profile && (
            <Card title="이웃 마을">
              <VillageVisibilitySwitch userId={userId} profile={profile} />
            </Card>
          )}
          <Card title="다시 보기">
            <div className="space-y-5">
              <ReplayTutorialButton />
              <div aria-hidden="true" className="h-px bg-[#edf2f3]" />
              <ReplayOnboardingLink />
            </div>
          </Card>
          <Card title="계정">
            <DeleteAccountSection />
          </Card>
        </div>
      </div>
      {process.env.NODE_ENV === 'development' && <ResetTodayRecords />}
    </main>
  );
}
