'use client';

import { useEffect, useState } from 'react';

import { AvatarPortrait, type Avatar } from '@/entities/profile';
import { cn } from '@/shared/lib';

import type { TutorialStep } from '../model/tutorial';

const LETTER_MS = 32;

const HINT: Record<'rotate' | 'select', string> = {
  rotate: '방을 드래그해 보세요',
  select: '이름표가 붙은 물건을 눌러 보세요',
};

/** Shows [text] one letter at a time, like a game's dialogue; skipped with reduced motion. */
function useTypewriter(text: string) {
  const [shown, setShown] = useState(0);
  // Reset synchronously when the line changes so the old line never flashes in full.
  const [current, setCurrent] = useState(text);
  if (current !== text) {
    setCurrent(text);
    setShown(0);
  }
  const [instant] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  useEffect(() => {
    if (instant) return;
    const timer = window.setInterval(() => {
      setShown((count) => {
        if (count + 1 >= text.length) window.clearInterval(timer);
        return Math.min(count + 1, text.length);
      });
    }, LETTER_MS);
    return () => window.clearInterval(timer);
  }, [text, instant]);
  const count = instant ? text.length : shown;
  return {
    visible: text.slice(0, count),
    done: count >= text.length,
    finish: () => setShown(text.length),
  };
}

/**
 * The user's own character explaining the room: portrait, name plate and a line that types
 * itself out. A click finishes the line, then moves on unless the step waits for an action.
 */
export function TutorialDialogue({
  name,
  avatar,
  step,
  index,
  total,
  onNext,
  onSkip,
}: {
  name: string;
  avatar: Avatar;
  step: TutorialStep;
  index: number;
  total: number;
  onNext: () => void;
  onSkip: () => void;
}) {
  const { visible, done, finish } = useTypewriter(step.text);
  const advance = () => {
    if (!done) finish();
    else if (!step.waitFor) onNext();
  };

  return (
    <section
      aria-label="방 사용법 안내"
      className="pointer-events-auto absolute inset-x-0 bottom-4 z-10 mx-auto w-[min(760px,calc(100%-1.5rem))] motion-safe:animate-graph-rise sm:bottom-8"
    >
      <AvatarPortrait
        avatar={avatar}
        className="absolute bottom-full left-3 -mb-6 size-28 overflow-hidden rounded-[28px] border-4 border-white bg-[linear-gradient(180deg,#e6f2f5,#cfe3e9)] shadow-[0_8px_20px_rgb(31_51_71/0.16)] motion-safe:animate-cell-pop sm:left-6 sm:size-36"
      />
      <div
        onClick={advance}
        className="relative cursor-pointer rounded-[24px] border border-[#e3ebed] bg-white/96 px-5 pt-9 pb-4 shadow-[0_16px_40px_rgb(31_51_71/0.16)] backdrop-blur sm:px-7 sm:pt-10 sm:pb-5"
      >
        <p className="absolute -top-4 left-34 rounded-full bg-[#397ea9] px-4 py-1.5 text-sm font-bold text-white shadow-[0_4px_10px_rgb(57_126_169/0.3)] sm:left-46">
          {name}
        </p>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onSkip();
          }}
          className="absolute top-3 right-4 cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-[#7a8b94] transition-colors hover:bg-[#f1f6f7] hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-[#397ea9]"
        >
          건너뛰기
        </button>
        {/* Screen readers get the whole line at once instead of every letter. */}
        <p className="sr-only" aria-live="polite">
          {step.text}
        </p>
        <p
          aria-hidden="true"
          className="min-h-[3.4em] text-[15px] leading-[1.7] font-medium break-keep text-[#1f2e3b] sm:text-[17px]"
        >
          {visible}
        </p>
        <div className="mt-2 flex items-center justify-between gap-3">
          <ol aria-label={`${total}단계 중 ${index + 1}단계`} className="flex gap-1.5">
            {Array.from({ length: total }, (_, dot) => (
              <li
                key={dot}
                className={cn(
                  'h-1.5 rounded-full transition-all duration-300',
                  dot === index ? 'w-5 bg-[#397ea9]' : 'w-1.5',
                  dot < index ? 'bg-[#9cc3d9]' : dot > index && 'bg-[#dce7eb]',
                )}
              />
            ))}
          </ol>
          {step.waitFor ? (
            <p
              className={cn(
                'rounded-full bg-[#eef6f9] px-3 py-1.5 text-xs font-bold text-[#397ea9] transition-opacity duration-300',
                done ? 'opacity-100 motion-safe:animate-pulse' : 'opacity-0',
              )}
            >
              {HINT[step.waitFor]}
            </p>
          ) : (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                advance();
              }}
              className="flex cursor-pointer items-center gap-1 rounded-xl bg-[#397ea9] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#2f6c92] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
            >
              {done ? (index === total - 1 ? '시작하기' : '다음') : '넘기기'}
              <span aria-hidden="true" className={cn(done && 'motion-safe:animate-bounce')}>
                ▸
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
