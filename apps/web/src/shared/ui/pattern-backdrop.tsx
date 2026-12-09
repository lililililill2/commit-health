import type { ReactNode } from 'react';

/** Full-screen login/onboarding background: soft gradient with rising health icons. */
export function PatternBackdrop({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_720px_450px_at_50%_48%,rgb(255_255_255/0.55),transparent),linear-gradient(180deg,#f8fbfa,#dcebee)] px-4 py-12 text-[#1b2a31]">
      {/* Tiles repeat vertically; the layer is one tile taller than the screen and rises by
          exactly one tile per loop, so icons leave the top and re-enter from the bottom. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[calc(100%+62.5vw)] bg-[url(/login/pattern.svg)] bg-size-[100%_auto] bg-repeat-y motion-safe:animate-pattern-rise"
      />
      {children}
    </main>
  );
}

/** White floating card used on the backdrop. */
export const backdropCardClass =
  'relative w-full rounded-[28px] bg-white shadow-[0_16px_48px_rgb(27_42_49/0.08),0_1px_2px_rgb(27_42_49/0.05)]';
