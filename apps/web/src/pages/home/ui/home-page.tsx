'use client';

import { useProfile } from '@/entities/profile';
import { useSession } from '@/entities/session';
import {
  GoogleLoginButton,
  LoginAlert,
  LoginLogo,
  LoginShell,
  LoginStatusButton,
  loginButtonClass,
} from '@/features/auth';
import { AccountNotice } from '@/features/delete-account';
import { OnboardingFlow } from '@/features/onboarding';
import { cn } from '@/shared/lib';
import { RoomStage } from '@/widgets/room-stage';

const retryButtonClass = cn(
  loginButtonClass,
  'cursor-pointer border-[#c9d7db] bg-white text-[#1b2a31] shadow-[0_2px_4px_rgb(27_42_49/0.06)] transition-colors hover:bg-[#f4f8f9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2f6c92]',
);

/** `account` is the `?account=` parameter: a notice after leaving or coming back. */
export function HomePage({ account }: { account?: string | string[] }) {
  return (
    <>
      <AccountNotice value={account} />
      <HomeContent />
    </>
  );
}

function HomeContent() {
  const session = useSession();
  const userId = session.data?.user.id;
  const profile = useProfile(userId);

  if (session.data && userId) {
    // A missing profile means the first login has not finished onboarding yet.
    if (profile.data === null) return <OnboardingFlow userId={userId} />;
    if (profile.data) return <RoomStage userId={userId} profile={profile.data} />;
    return (
      <LoginShell>
        <h1 className="sr-only">Commit Health</h1>
        <LoginLogo />
        <div className="mt-8 w-full space-y-4">
          {profile.isError && !profile.isFetching ? (
            <>
              <LoginAlert title="내 정보를 불러오지 못했어요">
                잠시 후 다시 시도해 주세요.
              </LoginAlert>
              <button
                type="button"
                onClick={() => void profile.refetch()}
                className={retryButtonClass}
              >
                다시 시도
              </button>
            </>
          ) : (
            <LoginStatusButton label="내 방을 준비하고 있어요" />
          )}
        </div>
      </LoginShell>
    );
  }

  return (
    <LoginShell>
      <h1 className="sr-only">
        {session.isPending || session.isError ? 'Commit Health' : 'Commit Health 로그인'}
      </h1>
      <LoginLogo />
      <div className="mt-8 w-full space-y-4">
        {session.isPending || (session.isError && session.isFetching) ? (
          <LoginStatusButton label="구글 계정을 확인하고 있어요" />
        ) : session.isError ? (
          <>
            <LoginAlert title="서버에 연결하지 못했어요">잠시 후 다시 시도해 주세요.</LoginAlert>
            <button
              type="button"
              onClick={() => void session.refetch()}
              className={retryButtonClass}
            >
              다시 시도
            </button>
          </>
        ) : (
          <GoogleLoginButton />
        )}
      </div>
    </LoginShell>
  );
}
