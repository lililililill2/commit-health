'use client';

import { useSession } from '@/entities/session';
import {
  GoogleLoginButton,
  LoginAlert,
  LoginLogo,
  LoginShell,
  LoginStatusButton,
  loginButtonClass,
} from '@/features/auth';
import { cn } from '@/shared/lib';
import { DormStage } from '@/widgets/dorm-stage';

export function HomePage() {
  const session = useSession();

  if (session.data) return <DormStage title="나의 기숙사" />;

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
              className={cn(
                loginButtonClass,
                'cursor-pointer border-[#c9d7db] bg-white text-[#1b2a31] shadow-[0_2px_4px_rgb(27_42_49/0.06)] transition-colors hover:bg-[#f4f8f9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2f6c92]',
              )}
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
