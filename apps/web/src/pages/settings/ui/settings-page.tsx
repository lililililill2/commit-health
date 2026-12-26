import Link from 'next/link';
import type { ReactNode } from 'react';

import { LogoutButton } from '@/features/auth';
import { DeleteAccountSection } from '@/features/delete-account';
import { AppConnectionSettings } from '@/features/manage-app-connection';
import { ResetTodayRecords } from '@/features/reset-today-records';
import { ReplayTutorialButton } from '@/features/room-tutorial';
import { cn } from '@/shared/lib';

/** The white card the my page uses, so both member pages read as one app. */
function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'rounded-[28px] bg-white p-5 shadow-[0_8px_24px_rgb(31_51_71/0.06)] sm:p-7',
        className,
      )}
    >
      {children}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="px-1 text-sm font-medium text-[#4a5f69]">{title}</h2>
      {children}
    </section>
  );
}

export function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-[880px] pb-10">
      <Link
        href="/"
        className="inline-flex min-h-11 cursor-pointer items-center text-sm text-[#4a5f69] transition-colors hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
      >
        ← 메인으로
      </Link>
      <h1 className="mt-6 text-[26px] font-bold">설정</h1>

      <div className="mt-8 space-y-8">
        <Group title="기기 연결">
          <Card>
            <div className="max-w-sm">
              <AppConnectionSettings />
            </div>
          </Card>
        </Group>

        <Group title="도움말">
          <Card>
            <div className="max-w-sm">
              <ReplayTutorialButton />
            </div>
          </Card>
        </Group>

        <Group title="계정">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <div className="space-y-3">
                <h3 className="text-lg font-bold">로그아웃</h3>
                <p className="text-sm text-[#4a5f69]">이 브라우저에서만 로그아웃해요.</p>
                <LogoutButton />
              </div>
            </Card>
            <Card>
              <DeleteAccountSection />
            </Card>
          </div>
        </Group>

        {process.env.NODE_ENV === 'development' && (
          <Group title="개발자">
            <Card>
              <div className="max-w-sm">
                <ResetTodayRecords />
              </div>
            </Card>
          </Group>
        )}
      </div>
    </main>
  );
}
