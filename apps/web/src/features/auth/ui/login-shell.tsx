import Image from 'next/image';
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib';

/** Shared full-screen background and card for the login and login-failure screens. */
export function LoginShell({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_720px_450px_at_50%_48%,rgb(255_255_255/0.55),transparent),linear-gradient(180deg,#f8fbfa,#dcebee)] px-4 py-12 text-[#1b2a31]">
      {/* Tiles repeat vertically; the layer is one tile taller than the screen and rises by
          exactly one tile per loop, so icons leave the top and re-enter from the bottom. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[calc(100%+62.5vw)] bg-[url(/login/pattern.svg)] bg-size-[100%_auto] bg-repeat-y motion-safe:animate-pattern-rise"
      />
      <section className="relative flex w-full max-w-120 flex-col items-center rounded-[28px] bg-white px-6 pt-12 pb-9 shadow-[0_16px_48px_rgb(27_42_49/0.08),0_1px_2px_rgb(27_42_49/0.05)] sm:px-11">
        {children}
      </section>
    </main>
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

export function LoginAlert({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex w-full gap-3 rounded-xl border border-[#f0c7c0] bg-[#fdf0ee] px-4 py-3.5 leading-normal"
    >
      <Image src="/login/alert.svg" alt="" width={20} height={20} className="mt-0.5 shrink-0" />
      <div className="space-y-0.5">
        <p className="text-sm font-bold text-[#9a3324]">{title}</p>
        <p className="text-[13px] text-[#6b3a33]">{children}</p>
      </div>
    </div>
  );
}
