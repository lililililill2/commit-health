import Link from 'next/link';

import { GoogleLoginButton, LoginShell } from '@/features/auth';

export function AuthErrorPage() {
  return (
    <LoginShell>
      <div className="space-y-3 text-center leading-normal">
        <h1 className="text-2xl font-bold">로그인하지 못했어요</h1>
        <p className="text-sm break-keep text-[#4a5f69]">
          구글 로그인이 취소됐거나 계정을 확인하지 못했어요.
        </p>
      </div>
      <div className="mt-8 w-full">
        <GoogleLoginButton label="Google로 다시 로그인" />
      </div>
      <Link
        href="/"
        className="mt-5 inline-flex min-h-11 items-center text-sm font-medium text-[#2f6c92] underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2f6c92]"
      >
        처음 화면으로
      </Link>
    </LoginShell>
  );
}
