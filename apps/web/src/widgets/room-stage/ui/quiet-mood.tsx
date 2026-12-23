'use client';

import { useEffect } from 'react';

import { cn } from '@/shared/lib';

/** Glowing dust that floats up: left %, size px, seconds to rise, seconds already risen. */
const MOTES = [
  [6, 6, 15, 2],
  [13, 4, 19, 11],
  [21, 8, 17, 7],
  [29, 5, 21, 16],
  [37, 4, 16, 4],
  [45, 7, 22, 13],
  [53, 5, 18, 1],
  [61, 4, 20, 9],
  [69, 8, 16, 14],
  [77, 5, 23, 5],
  [85, 6, 17, 10],
  [93, 4, 20, 18],
] as const;

/** The screen with every control gone: soft dark edges and rising lights over the turning room. */
export function QuietMood({ quiet, onLeave }: { quiet: boolean; onLeave: () => void }) {
  useEffect(() => {
    if (!quiet) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onLeave();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quiet, onLeave]);

  return (
    <>
      <div
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_center,transparent_48%,rgb(24_32_58/0.38))] transition-opacity ease-out',
          quiet ? 'opacity-100 duration-[2500ms]' : 'opacity-0 duration-700',
        )}
      >
        {MOTES.map(([left, size, seconds, risen]) => (
          <span
            key={left}
            className="animate-mote absolute -bottom-4 rounded-full bg-[#fff3c4] shadow-[0_0_12px_4px_rgb(255_226_140/0.7)] motion-reduce:hidden"
            style={{
              left: `${left}%`,
              width: size,
              height: size,
              animationDuration: `${seconds}s`,
              animationDelay: `-${risen}s`,
              animationPlayState: quiet ? 'running' : 'paused',
            }}
          />
        ))}
      </div>
      {quiet && (
        // Shows for a moment, then fades too; it stays focusable for the keyboard.
        <button
          type="button"
          autoFocus
          onClick={onLeave}
          className="animate-quiet-hint absolute bottom-10 left-1/2 -translate-x-1/2 cursor-pointer rounded-full bg-[#18203a]/55 px-5 py-2.5 text-sm font-medium whitespace-nowrap text-white backdrop-blur-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          화면을 누르면 돌아와요
        </button>
      )}
    </>
  );
}
