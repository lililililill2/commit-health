'use client';

import Image from 'next/image';
import { useState } from 'react';

import {
  CAFFEINE_BASIS,
  DAILY_TARGETS,
  SLEEP_RECOMMENDATION,
  formatSleepGoal,
  stepGoal,
  type AgeGroup,
  type Profile,
} from '@/entities/profile';
import { ErrorAlert } from '@/shared/ui';

import { useSaveProfile } from '../model/use-save-profile';
import { EditDialog, primaryButtonClass } from './edit-dialog';

export type EditableGoal =
  'dailyRecordTarget' | 'sleepGoalMinutes' | 'caffeineLimitMg' | 'stretchingPerWeek';

const dailyLabel = (value: number) =>
  `${value}개 · ${DAILY_TARGETS.find((option) => option.value === value)?.label ?? ''}`;

/** Next daily target among 2, 4 and 6, staying at the ends. */
function stepDaily(value: number, direction: 1 | -1) {
  const values = DAILY_TARGETS.map((option) => option.value as number);
  const index = Math.max(0, values.indexOf(value)) + direction;
  return values[Math.min(values.length - 1, Math.max(0, index))];
}

const GOALS: Record<
  EditableGoal,
  {
    label: string;
    title: string;
    description: string;
    format: (value: number) => string;
    hint: (ageGroup: AgeGroup) => string;
    step: (value: number, direction: 1 | -1) => number;
  }
> = {
  dailyRecordTarget: {
    label: '하루 기록',
    title: '하루 기록',
    description: '하루에 이만큼 기록할래요',
    format: dailyLabel,
    hint: () => '걸음 수를 뺀 6가지 기록 중에서 세요',
    step: stepDaily,
  },
  sleepGoalMinutes: {
    label: '수면 목표',
    title: '수면 목표',
    description: '하루에 이만큼은 자고 싶어요',
    format: formatSleepGoal,
    hint: (ageGroup) => `30분 단위로 바꿀 수 있어요 · ${SLEEP_RECOMMENDATION[ageGroup]}`,
    step: (value, direction) => stepGoal('sleepGoalMinutes', value, direction),
  },
  caffeineLimitMg: {
    label: '카페인 한도',
    title: '카페인 한도',
    description: '하루에 이만큼까지만 마실래요',
    format: (value) => `${value}mg`,
    hint: (ageGroup) => `25mg 단위로 바꿀 수 있어요 · ${CAFFEINE_BASIS[ageGroup]}`,
    step: (value, direction) => stepGoal('caffeineLimitMg', value, direction),
  },
  stretchingPerWeek: {
    label: '스트레칭',
    title: '스트레칭 목표',
    description: '일주일에 이만큼 할래요',
    format: (value) => `주 ${value}회`,
    hint: () => '일주일에 0~7회 중에서 골라요',
    step: (value, direction) => stepGoal('stretchingPerWeek', value, direction),
  },
};

function GoalDialog({
  goal,
  userId,
  profile,
  onClose,
}: {
  goal: EditableGoal;
  userId: string;
  profile: Profile;
  onClose: () => void;
}) {
  const config = GOALS[goal];
  const [value, setValue] = useState(profile.goals[goal]);
  const save = useSaveProfile(userId, profile);
  const lower = config.step(value, -1);
  const higher = config.step(value, 1);

  return (
    <EditDialog
      title={config.title}
      description={config.description}
      onClose={onClose}
      onSubmit={() => save.mutate({ [goal]: value }, { onSuccess: onClose })}
    >
      <div className="flex items-center justify-between rounded-2xl bg-[#f2f7f8] p-2">
        <button
          type="button"
          aria-label={`${config.label} 줄이기`}
          disabled={lower === value}
          onClick={() => setValue(lower)}
          className="cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-40"
        >
          <Image src="/onboarding/minus.svg" alt="" width={48} height={48} />
        </button>
        <output aria-live="polite" className="text-[28px] font-bold">
          {config.format(value)}
        </output>
        <button
          type="button"
          aria-label={`${config.label} 늘리기`}
          disabled={higher === value}
          onClick={() => setValue(higher)}
          className="cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-40"
        >
          <Image src="/onboarding/plus.svg" alt="" width={48} height={48} />
        </button>
      </div>
      <p className="text-[13px] text-[#55656f]">{config.hint(profile.ageGroup)}</p>
      {save.isError && (
        <ErrorAlert title="저장하지 못했어요">잠시 후 다시 시도해 주세요.</ErrorAlert>
      )}
      <button
        type="submit"
        disabled={save.isPending || value === profile.goals[goal]}
        className={primaryButtonClass}
      >
        {save.isPending ? '저장 중…' : '저장'}
      </button>
    </EditDialog>
  );
}

/** One goal on the my page; "변경" opens a stepper dialog that saves it to the profile. */
export function GoalChip({
  goal,
  userId,
  profile,
}: {
  goal: EditableGoal;
  userId: string;
  profile: Profile;
}) {
  const [open, setOpen] = useState(false);
  const config = GOALS[goal];
  return (
    <div className="min-w-0 rounded-[14px] bg-[#f2f7f8] px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[13px] text-[#55656f]">{config.label}</p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`${config.label} 변경`}
          className="cursor-pointer rounded text-xs font-bold text-[#397ea9] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
        >
          변경
        </button>
      </div>
      <p className="mt-1 truncate text-[17px] font-bold">{config.format(profile.goals[goal])}</p>
      {open && (
        <GoalDialog goal={goal} userId={userId} profile={profile} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}
