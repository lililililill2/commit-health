import Link from 'next/link';

import { LogoutButton } from '@/features/auth';
import { AppConnectionSettings } from '@/features/manage-app-connection';
import { ReplayOnboardingLink } from '@/features/onboarding';
import { ResetTodayRecords } from '@/features/reset-today-records';
import { ReplayTutorialButton } from '@/features/room-tutorial';
import { PageSheet } from '@/shared/ui';

export function SettingsPage() {
  return (
    <main className="relative isolate mx-auto w-full max-w-md">
      <PageSheet />
      <Link
        href="/"
        className="inline-flex min-h-11 cursor-pointer items-center text-sm text-[#4a5f69] transition-colors hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
      >
        ← 메인으로
      </Link>
      <h1 className="mt-8 text-2xl font-medium">설정</h1>
      <div className="mt-10">
        <AppConnectionSettings />
        <ReplayTutorialButton />
        <ReplayOnboardingLink />
        <LogoutButton />
        {process.env.NODE_ENV === 'development' && <ResetTodayRecords />}
      </div>
    </main>
  );
}
