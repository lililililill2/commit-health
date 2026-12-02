import Image from 'next/image';
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib';
import { ErrorAlert, PatternBackdrop, backdropCardClass } from '@/shared/ui';

/** Shared background and card for the login and login-failure screens. */
export function LoginShell({ children }: { children: ReactNode }) {
  return (
    <PatternBackdrop>
      <section
        className={cn(
          backdropCardClass,
          'flex max-w-120 flex-col items-center px-6 pt-12 pb-9 sm:px-11',
        )}
      >
        {children}
      </section>
    </PatternBackdrop>
  );
}

export function LoginLogo() {
  return (
    <Image
      src="/brand/commit-health-mark.png"
      alt="Commit Health"
      width={180}
      height={116}
      className="h-29 w-45"
      preload
    />
  );
}

export const loginButtonClass =
  'inline-flex h-[60px] w-full items-center justify-center gap-3 rounded-[14px] border text-[17px] leading-none font-medium';

export function LoginStatusButton({ label }: { label: string }) {
  return (
    <div
      role="status"
      className={cn(loginButtonClass, 'border-[#dce6e8] bg-[#eef3f4] text-[#4a5f69]')}
    >
      <Image
        src="/login/spinner.svg"
        alt=""
        width={22}
        height={22}
        className="animate-spin motion-reduce:animate-none"
      />
      {label}
    </div>
  );
}

/** Kept for existing callers; the alert now lives in shared/ui. */
export const LoginAlert = ErrorAlert;
