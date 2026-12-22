'use client';

import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { csrfHeaders, useSession } from '@/entities/session';
import { activityQueryKey, useTodayActivity, type ActivityDay } from '@/entities/activity';
import { dailyRecordKey, recentDays, useDailyRecord } from '@/entities/record-overview';
import { apiClient } from '@/shared/api';
import { cn } from '@/shared/lib';
import { activityError } from '../model/activity-api';
import { conditionChange, conditionLabel } from '../model/condition-label';

const primaryButton =
  'flex h-14 w-full cursor-pointer items-center justify-center rounded-[14px] bg-[#397ea9] font-bold text-white hover:bg-[#2f6d95] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-not-allowed disabled:opacity-50';

const STARS = [
  { className: 'top-0 right-[4%] size-3', delay: '0s' },
  { className: 'bottom-0 right-[14%] size-2', delay: '0.45s' },
  { className: 'top-0.5 right-[28%] size-2.5', delay: '0.9s' },
];

/**
 * The coloured part of the condition slider, from a deep blue at 0 to a bright sky blue at 100.
 * The track is inset by the thumb's radius so the fill ends right under the thumb's centre.
 * At 100 a light sweeps the bar and a few stars twinkle, all beneath the thumb.
 */
function ConditionBar({ score }: { score: number }) {
  const max = score === 100;
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-x-3 inset-y-0">
      <span className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 overflow-hidden rounded-full bg-[#1f3a52]/10">
        <span
          style={{
            width: `${score}%`,
            backgroundSize: score > 0 ? `${10_000 / score}% 100%` : undefined,
          }}
          className={cn(
            'absolute inset-y-0 left-0 overflow-hidden rounded-full bg-gradient-to-r from-[#3a6f96] via-[#5fb4e6] to-[#a6e6ff]',
            max && 'shadow-[0_0_12px_#a6e6ff]',
          )}
        >
          {max && (
            <span className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/90 to-transparent motion-safe:animate-bar-shine motion-reduce:hidden" />
          )}
        </span>
      </span>
      {max &&
        STARS.map((star) => (
          <svg
            key={star.delay}
            viewBox="0 0 10 10"
            style={{ animationDelay: star.delay }}
            className={cn(
              'absolute fill-white drop-shadow-[0_0_3px_#5fb4e6] motion-safe:animate-twinkle motion-reduce:hidden',
              star.className,
            )}
          >
            <path d="M5 0 6 4 10 5 6 6 5 10 4 6 0 5 4 4Z" />
          </svg>
        ))}
    </span>
  );
}

function ConditionEditor({ day, userId }: { day: ActivityDay; userId: string | undefined }) {
  const [score, setScore] = useState(day.condition?.score ?? 50);
  const [note, setNote] = useState(day.condition?.note ?? '');
  // The desktop widget can save while this panel is open; take its values when the record changes.
  const savedAt = day.condition?.updatedAt;
  const [shownSavedAt, setShownSavedAt] = useState(savedAt);
  if (savedAt !== shownSavedAt) {
    setShownSavedAt(savedAt);
    setScore(day.condition?.score ?? 50);
    setNote(day.condition?.note ?? '');
  }
  const history = useDailyRecord(userId, 'condition');
  const yesterday = history.data ? recentDays(history.data, 2)[0].value : null;
  const change = conditionChange(score, yesterday);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: async () =>
      (
        await apiClient.put<ActivityDay>(
          'activity/condition',
          { recordDate: day.recordDate, score, note },
          { headers: await csrfHeaders(userId) },
        )
      ).data,
    onSuccess: async (data) => {
      const queryKey = activityQueryKey(userId);
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, data);
      void queryClient.invalidateQueries({ queryKey: dailyRecordKey(userId, 'condition') });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: activityQueryKey(userId) });
    },
  });
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    save.mutate();
  }
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="panel-card p-5">
        <label htmlFor="condition-score" className="block text-[13px] text-[#55656f]">
          오늘 하루의 전체적인 컨디션
        </label>
        <div className="mt-1 flex items-end justify-between gap-3">
          <output
            htmlFor="condition-score"
            className="text-[40px] leading-none font-bold tabular-nums text-[#397ea9]"
          >
            {score}
            <span className="ml-1 text-sm font-medium text-[#55656f]">/ 100</span>
          </output>
          <p aria-live="polite" className="pb-1 text-right">
            <span className="block text-lg font-bold">{conditionLabel(score)}</span>
            {change && <span className="block text-[12px] text-[#55656f]">{change}</span>}
          </p>
        </div>
        <div className="relative mt-5">
          <ConditionBar score={score} />
          <input
            id="condition-score"
            type="range"
            min={0}
            max={100}
            step={1}
            value={score}
            onChange={(event) => {
              setScore(Number(event.target.value));
              save.reset();
            }}
            disabled={save.isPending}
            className="condition-range relative block min-h-11 w-full cursor-pointer disabled:cursor-not-allowed"
          />
        </div>
        <div className="flex justify-between text-[11px] text-[#55656f]">
          <span>0 · 매우 낮음</span>
          <span>100 · 매우 좋음</span>
        </div>
        <input
          id="condition-note"
          type="text"
          aria-label="오늘 컨디션 한마디 (선택)"
          maxLength={60}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            save.reset();
          }}
          disabled={save.isPending}
          placeholder="오늘 컨디션을 한마디로 남겨주세요 (선택)"
          className="mt-5 min-h-11 w-full rounded-lg border border-[#c9d6da] bg-white px-3 py-2 text-sm text-[#1b2a31] placeholder:text-[#8a9aa2] focus-visible:border-[#397ea9] focus-visible:outline-2 focus-visible:outline-[#397ea9] disabled:bg-[#f2f6f5]"
        />
      </div>
      {save.isSuccess && (
        <p role="status" className="text-sm text-[#2f7d57]">
          ✓ 오늘의 기록에 저장했어요.
        </p>
      )}
      {save.isError && (
        <p role="alert" className="text-sm text-[#9a3324]">
          {activityError(save.error)}
        </p>
      )}
      <button type="submit" disabled={save.isPending} className={primaryButton}>
        {save.isPending ? '저장 중…' : day.condition ? '수정사항 저장하기' : '저장하기'}
      </button>
      <p className="text-[12px] leading-5 text-[#55656f]">
        오늘은 언제든 수정할 수 있어요. 자정이 지나면 이전 날짜의 기록은 수정할 수 없어요.
      </p>
    </form>
  );
}
export function ConditionForm() {
  const session = useSession(),
    userId = session.data?.user.id,
    today = useTodayActivity(userId);
  if (today.isPending)
    return (
      <p role="status" className="text-sm text-[#4a5f69]">
        오늘 기록을 불러오는 중…
      </p>
    );
  if (!today.data)
    return (
      <p role="alert" className="text-sm">
        기록을 불러오지 못했어요.{' '}
        <button type="button" className="underline" onClick={() => void today.refetch()}>
          다시 시도
        </button>
      </p>
    );
  return <ConditionEditor key={today.data.recordDate} day={today.data} userId={userId} />;
}
