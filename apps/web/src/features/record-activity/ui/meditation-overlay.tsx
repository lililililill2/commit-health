'use client';

import { timerDigits, useTodayActivity } from '@/entities/activity';
import { useSession } from '@/entities/session';
import { cn } from '@/shared/lib';
import type { Meditation } from '../model/use-meditation';

const control =
  'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full bg-white/85 px-4 text-sm font-medium text-[#1f2e3b] shadow-[0_4px_12px_rgb(31_51_71/0.1)] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-50';

/** Drawn over the room while the character meditates: subtitles below, a few controls above. */
export function MeditationOverlay({ meditation }: { meditation: Meditation }) {
  const { state, line, totalSeconds, minimumSeconds } = meditation;
  const userId = useSession().data?.user.id;
  const today = useTodayActivity(userId);
  const left = Math.max(0, totalSeconds - state.seconds);
  const qualified = state.seconds >= minimumSeconds;

  if (state.phase === 'idle') return null;

  if (state.phase === 'finished') {
    const saved = state.record === 'saved';
    return (
      <div className="pointer-events-none absolute inset-x-0 bottom-8 flex justify-center px-4 sm:bottom-12">
        <section
          role="status"
          aria-labelledby="meditation-result"
          className="pointer-events-auto w-full max-w-md space-y-3 rounded-[24px] border border-white/80 bg-white/90 p-6 text-center shadow-[0_12px_40px_rgb(57_126_169/0.2)] backdrop-blur-xl"
        >
          <h2
            id="meditation-result"
            className={cn('text-lg font-bold', saved ? 'text-[#2f7d57]' : 'text-[#1f2e3b]')}
          >
            {saved ? '명상 완료 🎉' : qualified ? '기록을 저장하는 중이에요' : '명상을 마쳤어요'}
          </h2>
          {saved && (
            <p className="text-sm text-[#4a5f69]">
              오늘 기록에 저장했어요
              {today.data ? ` · 오늘 ${today.data.meditation.count}번째 명상` : ''}
            </p>
          )}
          {state.message && <p className="text-sm text-[#4a5f69]">{state.message}</p>}
          {state.record === 'retry' && (
            <button type="button" className={control} onClick={meditation.retrySave}>
              기록 다시 저장
            </button>
          )}
          <button
            type="button"
            onClick={meditation.close}
            disabled={state.record === 'saving'}
            className="flex h-12 w-full cursor-pointer items-center justify-center rounded-[14px] bg-[#397ea9] font-bold text-white hover:bg-[#2f6c92] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-50"
          >
            방으로 돌아가기
          </button>
        </section>
      </div>
    );
  }

  return (
    <>
      <div className="absolute top-5 right-5 flex items-center gap-2 sm:top-7 sm:right-8">
        <p
          className="rounded-full bg-white/85 px-4 py-2.5 text-sm font-medium tabular-nums shadow-[0_4px_12px_rgb(31_51_71/0.1)]"
          aria-label={`남은 시간 ${timerDigits(left).slice(3)}`}
        >
          {qualified && state.record === 'saved' ? '✓ 기록됨 · ' : ''}
          {timerDigits(left).slice(3)}
        </p>
        <button
          type="button"
          className={control}
          aria-pressed={meditation.ambientOn}
          onClick={meditation.toggleAmbient}
        >
          {meditation.ambientOn ? '배경음 끄기' : '배경음 켜기'}
        </button>
        {meditation.hasVoice && (
          <button
            type="button"
            className={control}
            aria-pressed={meditation.muted}
            onClick={meditation.toggleMute}
          >
            {meditation.muted ? '목소리 켜기' : '목소리 끄기'}
          </button>
        )}
        <button
          type="button"
          className={control}
          disabled={state.phase !== 'active'}
          onClick={meditation.togglePause}
        >
          {state.paused ? '이어 하기' : '일시정지'}
        </button>
        <button type="button" className={control} onClick={meditation.finish}>
          그만하기
        </button>
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-10 flex justify-center px-6 sm:bottom-16">
        {/* A new key per line remounts it, so each line fades in instead of snapping. */}
        <p
          key={state.paused ? 'paused' : line}
          aria-live="polite"
          className={cn(
            'max-w-2xl rounded-2xl px-6 py-4 text-center text-lg leading-relaxed shadow-lg backdrop-blur-sm transition-opacity duration-1000 starting:opacity-0 motion-reduce:transition-none sm:text-xl',
            line || state.paused ? 'bg-[#1b2a31]/72 text-white' : 'bg-[#1b2a31]/40 text-white/80',
          )}
        >
          {state.paused
            ? '잠시 멈췄어요. 준비되면 이어 하기를 눌러 주세요.'
            : line || '편하게 자리를 잡아요. 곧 안내가 시작돼요.'}
        </p>
      </div>
    </>
  );
}
