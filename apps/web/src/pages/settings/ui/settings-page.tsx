import Link from 'next/link';

import { LogoutButton } from '@/features/auth';
import { AppConnectionSettings } from '@/features/manage-app-connection';
import { ResetTodayRecords } from '@/features/reset-today-records';

export function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl">
      <Link
        href="/"
        className="inline-flex min-h-11 cursor-pointer items-center text-sm text-white/70 transition-colors hover:text-[#7db8ff] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7db8ff]"
      >
        ← 메인으로
      </Link>
      <h1 className="mt-8 text-2xl font-medium">설정</h1>
      <div className="mt-10 max-w-xs">
        <AppConnectionSettings />
        <LogoutButton />
        {process.env.NODE_ENV === 'development' && <ResetTodayRecords />}
      </div>
    </main>
  );
}
