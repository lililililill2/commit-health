'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';

import { useSession } from '@/entities/session';
import {
  formatSleepDuration,
  formatSleepTime,
  sleepDuration,
  SleepTimeline,
  suggestedSleepTimes,
  useTodaySleep,
} from '@/entities/sleep';

import { sleepSaveError, useRecordSleep, type SleepInput } from '../model/use-record-sleep';
import { SleepTimePicker } from './sleep-time-picker';

const buttonClass =
  'min-h-11 rounded-lg border border-[#d9e3e6] px-5 py-2.5 text-sm font-medium hover:bg-[#e8f0f2] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-not-allowed disabled:opacity-50';

const koreanDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' });
const LONG_SLEEP_MINUTES = 16 * 60;

function bedtimeDate(recordDate: string, bedtime: string, wakeTime: string): string {
  if (bedtime <= wakeTime) return recordDate;
  const date = new Date(recordDate);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

const primaryButton =
  'flex h-14 w-full cursor-pointer items-center justify-center rounded-[14px] bg-[#397ea9] font-bold text-white hover:bg-[#2f6d95] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-not-allowed disabled:opacity-50';

function GoalShare({ minutes, goalMinutes }: { minutes: number; goalMinutes?: number }) {
  if (!goalMinutes) return null;
  return (
    <span className="ml-2 text-sm font-medium text-[#55656f]">
      목표의 {Math.round((minutes / goalMinutes) * 100)}%
    </span>
  );
}

/** `goalMinutes` adds a "목표의 N%" note beside the duration. */
export function SleepRecordForm({ goalMinutes }: { goalMinutes?: number }) {
  const session = useSession();
  const today = useTodaySleep(session.data?.user.id);
  const save = useRecordSleep(session.data?.user.id);
  // Prefilled from the onboarding sleep goal so a usual night needs only a small adjustment.
  const [initial] = useState(() => suggestedSleepTimes(goalMinutes));
  const [bedtime, setBedtime] = useState(initial.bedtime);
  const [wakeTime, setWakeTime] = useState(initial.wakeTime);
  const [confirmation, setConfirmation] = useState<SleepInput | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const duration = sleepDuration(bedtime, wakeTime);
  const confirmationDuration = confirmation
    ? sleepDuration(confirmation.bedtime, confirmation.wakeTime)
    : null;

  useEffect(() => {
    if (confirmation) dialog.current?.showModal();
    else dialog.current?.close();
  }, [confirmation]);

  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!today.data || duration === null || save.isPending) return;
    save.reset();
    setConfirmation({ recordDate: today.data.recordDate, bedtime, wakeTime });
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!confirmation || save.isPending) return;
    try {
      await save.mutateAsync(confirmation);
      setConfirmation(null);
    } catch {
      // The mutation state keeps the failure visible without discarding the input.
    }
  }

  if (today.isPending)
    return (
      <p role="status" className="text-sm text-[#4a5f69]">
        수면 기록을 불러오는 중…
      </p>
    );
  if (!today.data)
    return (
      <div role="alert" className="space-y-4">
        <p>수면 기록을 불러오지 못했어요.</p>
        <button type="button" onClick={() => void today.refetch()} className={buttonClass}>
          다시 시도
        </button>
      </div>
    );

  const record = today.data.record;
  if (record) {
    const bed = formatSleepTime(record.bedtime);
    const wake = formatSleepTime(record.wakeTime);
    return (
      <section aria-labelledby="sleep-done-heading" className="space-y-4 panel-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 id="sleep-done-heading" className="text-[13px] text-[#55656f]">
            {record.recordDate} 기상 기준
          </h3>
          <span className="rounded-full bg-[#eaf6ef] px-3 py-1 text-[12px] font-bold text-[#2f7d57]">
            ✓ 확정됨
          </span>
        </div>
        <p className="text-[32px] leading-none font-bold text-[#397ea9]">
          {formatSleepDuration(record.durationMinutes)}
          <GoalShare minutes={record.durationMinutes} goalMinutes={goalMinutes} />
        </p>
        <SleepTimeline bedtime={bed} wakeTime={wake} />
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-[12px] text-[#55656f]">잠든 시간</dt>
            <dd className="font-bold">
              {koreanDate.format(new Date(record.bedtime)).slice(5)} {bed}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-[#55656f]">일어난 시간</dt>
            <dd className="font-bold">
              {koreanDate.format(new Date(record.wakeTime)).slice(5)} {wake}
            </dd>
          </div>
        </dl>
        <p className="text-[12px] text-[#55656f]">확정한 기록은 수정할 수 없어요.</p>
      </section>
    );
  }

  return (
    <>
      <form onSubmit={review} className="space-y-4">
        <div aria-live="polite" className="space-y-4 panel-card p-5">
          <div>
            <p className="text-[13px] text-[#55656f]">
              대략 잔 시간 · {today.data.recordDate} 기상
            </p>
            <p className="mt-1 text-[32px] leading-none font-bold text-[#397ea9]">
              {duration === null ? (
                <span className="text-lg text-[#55656f]">시간을 골라 주세요</span>
              ) : (
                <>
                  {formatSleepDuration(duration)}
                  <GoalShare minutes={duration} goalMinutes={goalMinutes} />
                </>
              )}
            </p>
            {bedtime && wakeTime && bedtime === wakeTime && (
              <p className="mt-2 text-sm text-[#9a3324]">
                잠든 시간과 일어난 시간을 다르게 선택해 주세요.
              </p>
            )}
          </div>
          <SleepTimeline bedtime={bedtime} wakeTime={wakeTime} />
        </div>
        <div className="grid gap-4 panel-card p-5 sm:grid-cols-2">
          {[
            {
              id: 'bedtime',
              label: '잠든 시간',
              previewHour: '23',
              date:
                duration === null
                  ? undefined
                  : bedtimeDate(today.data.recordDate, bedtime, wakeTime),
              value: bedtime,
              change: setBedtime,
            },
            {
              id: 'wake-time',
              label: '일어난 시간',
              previewHour: '07',
              date: today.data.recordDate,
              value: wakeTime,
              change: setWakeTime,
            },
          ].map((field) => (
            <SleepTimePicker
              key={field.id}
              label={field.label}
              date={field.date}
              previewHour={field.previewHour}
              value={field.value}
              onChange={field.change}
            />
          ))}
        </div>
        <p className="text-[12px] leading-5 text-[#55656f]">
          {goalMinutes
            ? '목표 수면 시간에 맞춰 미리 채워 두었어요. 실제 시간에 맞게 조금만 움직여 주세요. '
            : ''}
          15분 단위로 골라 주세요. 자정을 넘겨 잤더라도 수면 시간은 일어난 날에 기록돼요. 예: 어제
          23:00에 잠들어 오늘 07:00에 일어나면 오늘 기록에 8시간이 저장돼요.
        </p>
        <button
          type="submit"
          disabled={duration === null || save.isPending}
          className={primaryButton}
        >
          기록 확인하기
        </button>
      </form>
      <dialog
        ref={dialog}
        aria-labelledby="sleep-confirm-heading"
        aria-describedby="sleep-confirm-warning"
        onClose={() => setConfirmation(null)}
        onCancel={(event) => {
          if (save.isPending) event.preventDefault();
        }}
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-[#d9e3e6] bg-white p-6 text-[#1b2a31] backdrop:bg-black/70"
      >
        <form onSubmit={(event) => void confirm(event)}>
          <h2 id="sleep-confirm-heading" className="text-lg font-medium">
            수면 기록을 확정할까요?
          </h2>
          {confirmation && confirmationDuration !== null && (
            <div className="mt-5 space-y-2 text-sm">
              <p>기록 날짜 {confirmation.recordDate} · 한국 시간</p>
              <p>
                잠든 시간{' '}
                {bedtimeDate(confirmation.recordDate, confirmation.bedtime, confirmation.wakeTime)}{' '}
                {confirmation.bedtime}
              </p>
              <p>
                일어난 시간 {confirmation.recordDate} {confirmation.wakeTime}
              </p>
              <div className="rounded-lg bg-[#f2f6f5] p-3">
                <p className="text-[#4a5f69]">대략 잔 시간</p>
                <p className="mt-1 text-xl font-medium">
                  {formatSleepDuration(confirmationDuration)}
                </p>
              </div>
              {confirmationDuration >= LONG_SLEEP_MINUTES && (
                <p className="text-[#8a5a00]">
                  잔 시간이 길게 계산됐어요. 잠든 날짜와 두 시각을 다시 확인해 주세요.
                </p>
              )}
            </div>
          )}
          <p id="sleep-confirm-warning" className="mt-5 text-sm leading-6 text-[#8a5a00]">
            확정하면 오늘의 수면 기록은 다시 수정할 수 없어요. 날짜와 시간을 확인해 주세요.
          </p>
          {save.isError && (
            <p role="alert" className="mt-4 text-sm text-[#9a3324]">
              {sleepSaveError(save.error)}
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={save.isPending}
              onClick={() => setConfirmation(null)}
              className={buttonClass}
            >
              돌아가기
            </button>
            <button type="submit" disabled={save.isPending} className={buttonClass}>
              {save.isPending ? '저장 중…' : '확정하기'}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
