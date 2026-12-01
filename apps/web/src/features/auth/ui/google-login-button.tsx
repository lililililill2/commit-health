import Image from 'next/image';

import { apiBaseUrl } from '@/shared/api';
import { cn } from '@/shared/lib';

import { loginButtonClass } from './login-shell';

export function GoogleLoginButton({ label = 'Google 계정으로 시작하기' }: { label?: string }) {
  return (
    <a
      href={`${apiBaseUrl.replace(/\/$/, '')}/auth/google`}
      className={cn(
        loginButtonClass,
        'border-[#c9d7db] bg-white text-[#1b2a31] shadow-[0_2px_4px_rgb(27_42_49/0.06)] transition-colors hover:bg-[#f4f8f9] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2f6c92]',
      )}
    >
      <Image src="/brand/google-g.png" alt="" width={20} height={20} className="size-5" />
      {label}
    </a>
  );
}
