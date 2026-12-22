import Link from 'next/link';

import { LogoutButton } from '@/features/auth';
import { DesktopConnectionSettings } from '@/features/connect-desktop-widget';
import { AppConnectionSettings } from '@/features/manage-app-connection';
import { ResetTodayRecords } from '@/features/reset-today-records';
import { ReplayTutorialButton } from '@/features/room-tutorial';

export function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl">
      <Link
        href="/"
        className="inline-flex min-h-11 cursor-pointer items-center text-sm text-[#4a5f69] transition-colors hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
      >
        ← 메인으로
      </Link>
      <h1 className="mt-8 text-2xl font-medium">설정</h1>
      <div className="mt-10 max-w-xs">
        <AppConnectionSettings />
        <DesktopConnectionSettings />
        <ReplayTutorialButton />
        <LogoutButton />
        {process.env.NODE_ENV === 'development' && <ResetTodayRecords />}
      </div>
    </main>
  );
}
