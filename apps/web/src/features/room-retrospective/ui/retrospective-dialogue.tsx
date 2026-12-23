'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { AvatarPortrait, type Avatar } from '@/entities/profile';
import { cn, useTypewriter } from '@/shared/lib';

import { askLine, LOCK_RULE, RETRO_PERIODS, type RetroPeriod } from '../model/retrospective';
import { visualFor, type VisualKind } from '../model/retro-visual';
import {
  useRetrospective,
  useRetrospectiveReward,
  useRetrospectiveStatus,
} from '../model/use-retrospective';
import { RetroVisual } from './retro-visual';
const LOADING = '잠깐만요, 기록을 살펴보고 있어요…';
const FAILED = '지금은 기록을 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.';

const primaryClass =
  'flex cursor-pointer items-center gap-1 rounded-xl bg-[#397ea9] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#2f6c92] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]';
const lockedClass =
  'flex cursor-default flex-col items-start rounded-xl bg-[#f1f4f5] px-4 py-2 text-sm leading-tight font-bold text-[#8a99a2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]';
const secondaryClass =
  'cursor-pointer rounded-xl bg-[#eef6f9] px-4 py-2 text-sm font-bold text-[#397ea9] transition-colors hover:bg-[#e1eff5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]';

/**
 * Pressing the character: it asks which period to look back over, then talks through the
 * server's lines one at a time, in the same dialogue box as the room tutorial.
 */
export function RetrospectiveDialogue({
  userId,
  name,
  avatar,
  onClose,
}: {
  userId: string;
  name: string;
  avatar: Avatar;
  onClose: () => void;
}) {
  const [period, setPeriod] = useState<RetroPeriod | null>(null);
  const [index, setIndex] = useState(0);
  const status = useRetrospectiveStatus(userId).data;
  const retro = useRetrospective(userId, period);
  const lines = retro.data?.lines ?? [];
  const statusOf = (key: RetroPeriod) => status?.periods.find((item) => item.period === key);

  const text =
    period === null
      ? askLine(status)
      : retro.isError
        ? FAILED
        : retro.data
          ? (lines[index] ?? '')
          : LOADING;
  const { visible, done, finish } = useTypewriter(text);
  const talking = period !== null && retro.data !== undefined;
  const last = talking && index >= lines.length - 1;
  const finished = talking && last && done;
  // The chart for each line: the topic it names, else the one before it.
  const kinds = lines.reduce<VisualKind[]>(
    (all, line) => [...all, visualFor(line, all.at(-1) ?? 'summary')],
    [],
  );
  const chart = retro.data?.complete ? retro.data.chart : undefined;

  // Coins once the last line of a full look back has been read; asked once per period here,
  // and the server gives them only once a day anyway.
  const reward = useRetrospectiveReward(userId);
  const asked = useRef(new Set<RetroPeriod>());
  const { mutate: claim } = reward;
  const complete = retro.data?.complete === true;
  useEffect(() => {
    if (!finished || !complete || period === null || asked.current.has(period)) return;
    asked.current.add(period);
    claim(period);
  }, [finished, complete, period, claim]);

  const choose = (next: RetroPeriod | null) => {
    setPeriod(next);
    setIndex(0);
  };
  const advance = () => {
    if (!done) finish();
    else if (talking && !last) setIndex(index + 1);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  let actions: ReactNode = null;
  if (period === null) {
    actions = (
      <>
        {RETRO_PERIODS.map((item) => {
          const state = statusOf(item.period);
          return state && !state.open ? (
            // Locked: not pressable; the rule shows in small print beside the buttons.
            <button key={item.period} type="button" aria-disabled="true" className={lockedClass}>
              <span className="flex items-center gap-1">
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <rect x="5" y="11" width="14" height="10" rx="2" />
                  <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                </svg>
                {item.label}
              </span>
              <span className="text-[11px] font-medium">
                {state.recorded}/{state.need}일 모였어요
              </span>
            </button>
          ) : (
            <button
              key={item.period}
              type="button"
              onClick={() => choose(item.period)}
              className={cn(primaryClass, 'flex-col items-start gap-0 leading-tight')}
            >
              {item.label}
              <span className="text-[11px] font-medium text-white/75">{item.range}</span>
            </button>
          );
        })}
      </>
    );
  } else if (retro.isError) {
    actions = (
      <>
        <button type="button" onClick={() => void retro.refetch()} className={primaryClass}>
          다시 시도
        </button>
        <button type="button" onClick={() => choose(null)} className={secondaryClass}>
          다른 기간 보기
        </button>
      </>
    );
  } else if (finished) {
    actions = (
      <>
        {complete && reward.data && (
          <p
            role="status"
            className={cn(
              'self-center rounded-full px-3 py-1.5 text-xs font-bold',
              reward.data.rewarded
                ? 'bg-[#fff4dc] text-[#b7791f] motion-safe:animate-cell-pop'
                : 'bg-[#f1f6f7] text-[#7a8b94]',
            )}
          >
            {reward.data.rewarded
              ? `+${reward.data.coins} 코인 받았어요!`
              : '오늘 회고 코인은 이미 받았어요'}
          </p>
        )}
        <button type="button" onClick={() => choose(null)} className={secondaryClass}>
          다른 기간 보기
        </button>
        <button type="button" onClick={onClose} className={primaryClass}>
          닫기
        </button>
      </>
    );
  } else if (talking) {
    actions = (
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          advance();
        }}
        className={primaryClass}
      >
        {done ? '다음' : '넘기기'}
        <span aria-hidden="true" className={cn(done && 'motion-safe:animate-bounce')}>
          ▸
        </span>
      </button>
    );
  }

  return (
    <section
      aria-label="캐릭터와 기록 돌아보기"
      className="pointer-events-auto absolute inset-x-0 bottom-4 z-10 mx-auto w-[min(760px,calc(100%-1.5rem))] motion-safe:animate-graph-rise sm:bottom-8"
    >
      {talking && chart && kinds[index] && (
        <RetroVisual
          kind={kinds[index]}
          chart={chart}
          // Above the box on small screens; on wide ones out at the right edge of the room.
          className="absolute right-0 bottom-full mb-4 w-[min(340px,calc(100%-8rem))] sm:w-[min(400px,calc(100%-12rem))] lg:right-[calc((min(760px,100vw-1.5rem)-100vw)/2+2rem)]"
        />
      )}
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
            onClose();
          }}
          className="absolute top-3 right-4 cursor-pointer rounded-lg px-2 py-1 text-xs font-medium text-[#7a8b94] transition-colors hover:bg-[#f1f6f7] hover:text-[#397ea9] focus-visible:outline-2 focus-visible:outline-[#397ea9]"
        >
          닫기
        </button>
        <p className="sr-only" aria-live="polite">
          {text}
        </p>
        <p
          aria-hidden="true"
          className={cn(
            'min-h-[3.4em] text-[15px] leading-[1.7] font-medium break-keep text-[#1f2e3b] sm:text-[17px]',
            text === LOADING && 'motion-safe:animate-pulse',
          )}
        >
          {visible}
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          {talking ? (
            <ol aria-label={`${lines.length}개 중 ${index + 1}번째`} className="flex gap-1.5">
              {lines.map((_, dot) => (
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
          ) : period === null && status?.periods.some((item) => !item.open) ? (
            // Seen without hovering: why some periods are locked.
            <p className="text-xs font-medium text-[#7a8b94]">{LOCK_RULE}</p>
          ) : (
            <span />
          )}
          {/* Choices appear once the question has finished typing. */}
          <div
            onClick={(event) => event.stopPropagation()}
            className={cn(
              'flex flex-wrap justify-end gap-2 transition-opacity duration-300',
              done || talking ? 'opacity-100' : 'pointer-events-none opacity-0',
            )}
          >
            {actions}
          </div>
        </div>
      </div>
    </section>
  );
}
