'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import {
  AGE_GROUP_LABEL,
  AvatarPreview,
  CAFFEINE_BASIS,
  CharacterEditor,
  DAILY_TARGETS,
  DEFAULT_AVATAR,
  DEFAULT_CAFFEINE_LIMIT,
  NICKNAME_PATTERN,
  formatSleepGoal,
  profileKey,
  stepGoal,
  type GoalField,
  type Profile,
  type ProfileInput,
} from '@/entities/profile';
import { csrfHeaders } from '@/entities/session';
import { apiClient } from '@/shared/api';
import { ErrorAlert, PatternBackdrop } from '@/shared/ui';

import {
  DEFAULT_GOALS,
  readStoredDraft,
  writeStoredDraft,
  type OnboardingDraft,
} from '../model/onboarding-draft';
import { ChoiceCard, OnboardingFrame, primaryButtonClass } from './onboarding-frame';

const STEP = { welcome: 0, nickname: 1, age: 2, daily: 3, goals: 4, character: 5, confirm: 6 };
const NICKNAME_TAKEN = '이미 사용 중인 닉네임이에요. 다른 이름을 입력해 주세요.';

const GOALS: { field: GoalField; title: string; caption: string; format: (v: number) => string }[] =
  [
    {
      field: 'sleepGoalMinutes',
      title: '수면 시간',
      caption: '하루 목표',
      format: formatSleepGoal,
    },
    {
      field: 'caffeineLimitMg',
      title: '카페인 한도',
      caption: '하루 최대',
      format: (v) => `${v}mg`,
    },
    {
      field: 'stretchingPerWeek',
      title: '스트레칭',
      caption: '일주일 목표',
      format: (v) => `주 ${v}회`,
    },
    {
      field: 'meditationPerWeek',
      title: '명상',
      caption: '일주일 목표',
      format: (v) => `주 ${v}회`,
    },
    {
      field: 'stepsGoal',
      title: '걸음 수',
      caption: '하루 목표',
      format: (v) => `하루 ${v.toLocaleString('ko-KR')}보`,
    },
  ];

const initialDraft = (): OnboardingDraft => ({
  nickname: '',
  ageGroup: null,
  avatar: DEFAULT_AVATAR,
  ...DEFAULT_GOALS,
});

/**
 * First-login setup: nickname, age group, goals and character, saved as the user profile.
 * `replay` goes through it again from the start: nothing changes until the last step is saved.
 */
export function OnboardingFlow({ userId, replay = false }: { userId: string; replay?: boolean }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  // This flow only mounts on the client after the profile query, so storage is available here.
  // It resumes an unfinished onboarding from this browser.
  const [stored] = useState(() =>
    replay || typeof window === 'undefined' ? null : readStoredDraft(window.localStorage, userId),
  );
  const [step, setStep] = useState(stored?.step ?? STEP.welcome);
  const [draft, setDraft] = useState<OnboardingDraft>(() => stored?.draft ?? initialDraft());
  const [nicknameError, setNicknameError] = useState<string>();
  const [saved, setSaved] = useState<Profile>();
  // Set while fixing one answer from the confirm step: finishing it returns straight there.
  const [fromConfirm, setFromConfirm] = useState(false);

  useEffect(() => {
    if (!saved && !replay) writeStoredDraft(window.localStorage, userId, { step, draft });
  }, [saved, replay, userId, step, draft]);

  const save = useMutation({
    mutationFn: async (input: ProfileInput) =>
      (
        await apiClient.put<{ profile: Profile }>('profile', input, {
          headers: await csrfHeaders(userId),
        })
      ).data.profile,
    onSuccess: (profile) => {
      writeStoredDraft(window.localStorage, userId, null);
      setSaved(profile);
    },
    onError: (error) => {
      if (isAxiosError(error) && error.response?.status === 409) {
        setNicknameError(NICKNAME_TAKEN);
        setFromConfirm(true);
        setStep(STEP.nickname);
      }
    },
  });

  const update = (change: Partial<OnboardingDraft>) =>
    setDraft((current) => ({ ...current, ...change }));
  const backToConfirm = () => {
    setFromConfirm(false);
    setStep(STEP.confirm);
  };
  const back = () =>
    fromConfirm ? backToConfirm() : setStep((current) => Math.max(STEP.nickname, current - 1));
  const next = () => (fromConfirm ? backToConfirm() : setStep((current) => current + 1));
  const edit = (target: number) => {
    setFromConfirm(true);
    setStep(target);
  };
  const nextLabel = fromConfirm ? '수정 완료' : '다음';

  const nicknameValid = NICKNAME_PATTERN.test(draft.nickname);
  const ageGroup = draft.ageGroup;
  const dailyLabel = DAILY_TARGETS.find((option) => option.value === draft.dailyRecordTarget);

  let card;
  if (saved) {
    card = (
      <OnboardingFrame
        title="준비 끝!"
        footer={
          <button
            type="button"
            className={primaryButtonClass}
            onClick={() => {
              queryClient.setQueryData(profileKey(userId), saved);
              if (replay) router.push('/');
            }}
          >
            방으로 들어가기
          </button>
        }
      >
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="size-40 overflow-hidden rounded-full bg-[#d4e8ed]">
            <AvatarPreview avatar={saved.avatar} label={`${saved.nickname}님의 캐릭터`} />
          </div>
          <p className="text-[15px] leading-[1.55] text-[#4a5f69]">
            {saved.nickname}님의 방이 생겼어요.
            <br />
            오늘 첫 기록을 남겨 볼까요?
          </p>
        </div>
      </OnboardingFrame>
    );
  } else if (step === STEP.welcome) {
    card = (
      <OnboardingFrame
        step={0}
        onBack={replay ? () => router.push('/settings') : undefined}
        title="반가워요!"
        description="캐릭터와 방을 만들어요. 1분이면 끝나요."
        footer={
          <button type="button" className={primaryButtonClass} onClick={next}>
            시작하기
          </button>
        }
      />
    );
  } else if (step === STEP.nickname) {
    card = (
      <OnboardingFrame
        step={1}
        onBack={fromConfirm ? backToConfirm : () => setStep(STEP.welcome)}
        title="뭐라고 부를까요?"
        footer={
          <button
            type="button"
            className={primaryButtonClass}
            disabled={!nicknameValid}
            onClick={next}
          >
            {nextLabel}
          </button>
        }
      >
        <div className="space-y-2">
          <label
            htmlFor="nickname"
            className="block text-[13px] leading-none font-medium text-[#4a5f69]"
          >
            닉네임
          </label>
          <div className="relative">
            <input
              id="nickname"
              value={draft.nickname}
              maxLength={10}
              autoComplete="nickname"
              aria-invalid={Boolean(nicknameError)}
              aria-describedby="nickname-help"
              onChange={(event) => {
                setNicknameError(undefined);
                update({ nickname: event.target.value.trim() });
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && nicknameValid) next();
              }}
              className="h-14 w-full rounded-[14px] border-2 border-[#d9e3e6] px-4.5 pr-16 text-base font-medium text-[#1b2a31] outline-none focus:border-[#397ea9] aria-invalid:border-[#c4553f]"
            />
            <span className="pointer-events-none absolute top-1/2 right-4.5 -translate-y-1/2 text-[13px] text-[#6d828b]">
              {draft.nickname.length}/10
            </span>
          </div>
          <p
            id="nickname-help"
            role={nicknameError ? 'alert' : undefined}
            className={nicknameError ? 'text-[13px] text-[#9a3324]' : 'text-[13px] text-[#6d828b]'}
          >
            {nicknameError ?? '2~10자, 한글·영문·숫자를 쓸 수 있어요.'}
          </p>
        </div>
      </OnboardingFrame>
    );
  } else if (step === STEP.age) {
    card = (
      <OnboardingFrame
        step={2}
        onBack={back}
        title="어디에 해당하나요?"
        description="둘 중 하나를 골라 주세요."
        footer={
          <button type="button" className={primaryButtonClass} disabled={!ageGroup} onClick={next}>
            {nextLabel}
          </button>
        }
      >
        <div role="radiogroup" aria-label="나이대" className="flex gap-3">
          {(['TEEN', 'ADULT'] as const).map((group) => (
            <ChoiceCard
              key={group}
              title={AGE_GROUP_LABEL[group]}
              caption={group === 'TEEN' ? '14~18세' : '19세 이상'}
              selected={ageGroup === group}
              // The caffeine limit follows the age group until the user edits it on the next steps.
              onSelect={() =>
                update({ ageGroup: group, caffeineLimitMg: DEFAULT_CAFFEINE_LIMIT[group] })
              }
            />
          ))}
        </div>
      </OnboardingFrame>
    );
  } else if (step === STEP.daily) {
    card = (
      <OnboardingFrame
        step={3}
        onBack={back}
        title="하루에 몇 개씩 해 볼까요?"
        description="어떤 기록을 할지는 그날그날 골라요."
        footer={
          <button type="button" className={primaryButtonClass} onClick={next}>
            {nextLabel}
          </button>
        }
      >
        <div className="space-y-4">
          <div role="radiogroup" aria-label="하루 기록 개수" className="flex gap-3">
            {DAILY_TARGETS.map((option) => (
              <ChoiceCard
                key={option.value}
                title={option.label}
                caption={`하루 ${option.value}개`}
                selected={draft.dailyRecordTarget === option.value}
                onSelect={() => update({ dailyRecordTarget: option.value })}
              />
            ))}
          </div>
          <p className="text-[13px] text-[#6d828b]">나중에 설정에서 바꿀 수 있어요.</p>
        </div>
      </OnboardingFrame>
    );
  } else if (step === STEP.goals) {
    card = (
      <OnboardingFrame
        step={4}
        onBack={back}
        title="목표를 정해 볼까요?"
        description="그대로 넘어가도 돼요."
        footer={
          <button type="button" className={primaryButtonClass} onClick={next}>
            {nextLabel}
          </button>
        }
      >
        <ul className="space-y-3">
          {GOALS.map(({ field, title, caption, format }) => (
            <li
              key={field}
              className="flex items-center justify-between rounded-[14px] border border-[#d9e3e6] py-3.5 pr-3.5 pl-5"
            >
              <div className="space-y-0.5 leading-[1.3]">
                <p className="text-base font-bold text-[#1b2a31]">{title}</p>
                <p className="text-[13px] text-[#6d828b]">{caption}</p>
                {field === 'caffeineLimitMg' && ageGroup && (
                  <p className="text-[13px] text-[#55656f]">{CAFFEINE_BASIS[ageGroup]}</p>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  aria-label={`${title} 줄이기`}
                  className="cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-[#397ea9]"
                  onClick={() => update({ [field]: stepGoal(field, draft[field], -1) })}
                >
                  <Image src="/onboarding/minus.svg" alt="" width={36} height={36} />
                </button>
                <output
                  aria-live="polite"
                  className="w-24 text-center text-base font-bold text-[#1b2a31]"
                >
                  {format(draft[field])}
                </output>
                <button
                  type="button"
                  aria-label={`${title} 늘리기`}
                  className="cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-[#397ea9]"
                  onClick={() => update({ [field]: stepGoal(field, draft[field], 1) })}
                >
                  <Image src="/onboarding/plus.svg" alt="" width={36} height={36} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </OnboardingFrame>
    );
  } else if (step === STEP.character) {
    card = (
      <OnboardingFrame
        step={5}
        wide
        onBack={back}
        title="나만의 캐릭터를 만들어요"
        description="나중에 마이페이지에서 바꿀 수 있어요."
        footer={
          <button type="button" className={primaryButtonClass} onClick={next}>
            {nextLabel}
          </button>
        }
      >
        <CharacterEditor avatar={draft.avatar} onChange={(avatar) => update({ avatar })} />
      </OnboardingFrame>
    );
  } else {
    const rows: { label: string; value: string; step: number }[] = [
      {
        label: '하루 기록',
        value: `${draft.dailyRecordTarget}개 (${dailyLabel?.label ?? ''})`,
        step: STEP.daily,
      },
      ...GOALS.map(({ field, title, format }) => ({
        label:
          field === 'caffeineLimitMg'
            ? '카페인 한도'
            : field === 'sleepGoalMinutes'
              ? '수면 목표'
              : title,
        value: field === 'caffeineLimitMg' ? `하루 ${format(draft[field])}` : format(draft[field]),
        step: STEP.goals,
      })),
    ];
    card = (
      <OnboardingFrame
        step={6}
        onBack={back}
        title="이대로 시작할까요?"
        description="틀린 곳이 있으면 눌러서 고칠 수 있어요."
        footer={
          <div className="space-y-4">
            {save.isError && !nicknameError && (
              <ErrorAlert title="저장하지 못했어요">
                인터넷 연결을 확인하고 다시 시도해 주세요. 입력한 내용은 그대로 있어요.
              </ErrorAlert>
            )}
            <button
              type="button"
              className={primaryButtonClass}
              disabled={save.isPending || !ageGroup || !nicknameValid}
              onClick={() => {
                if (!ageGroup) return;
                const { nickname, avatar, ...goals } = draft;
                save.mutate({ ...goals, nickname, ageGroup, avatar });
              }}
            >
              {save.isPending ? '저장하는 중…' : '완료'}
            </button>
          </div>
        }
      >
        <div className="flex items-center gap-4">
          <button
            type="button"
            aria-label="캐릭터 고치기"
            onClick={() => edit(STEP.character)}
            className="size-18 cursor-pointer overflow-hidden rounded-full bg-[#d4e8ed] outline-offset-4 outline-[#397ea9]/50 transition-[outline-color] hover:outline-2 focus-visible:outline-2 focus-visible:outline-[#397ea9]"
          >
            <AvatarPreview avatar={draft.avatar} label="내 캐릭터" />
          </button>
          <span className="flex flex-col items-start gap-0.5 leading-[1.3]">
            <button
              type="button"
              aria-label={`닉네임 ${draft.nickname} 고치기`}
              onClick={() => edit(STEP.nickname)}
              className="-mx-1.5 cursor-pointer rounded-md px-1.5 text-left text-lg font-bold text-[#1b2a31] outline-[#397ea9]/50 hover:outline-2 focus-visible:outline-2 focus-visible:outline-[#397ea9]"
            >
              {draft.nickname}
            </button>
            <button
              type="button"
              aria-label={`나이대 ${ageGroup ? AGE_GROUP_LABEL[ageGroup] : ''} 고치기`}
              onClick={() => edit(STEP.age)}
              className="-mx-1.5 cursor-pointer rounded-md px-1.5 text-left text-[13px] text-[#6d828b] outline-[#397ea9]/50 hover:outline-2 focus-visible:outline-2 focus-visible:outline-[#397ea9]"
            >
              {ageGroup ? AGE_GROUP_LABEL[ageGroup] : ''}
            </button>
          </span>
        </div>
        <ul className="rounded-2xl border border-[#d9e3e6] px-5 py-1">
          {rows.map((row) => (
            <li key={row.label} className="border-b border-[#edf2f3] last:border-b-0">
              <button
                type="button"
                onClick={() => edit(row.step)}
                className="flex w-full cursor-pointer items-center justify-between py-3.5 text-sm leading-none focus-visible:outline-2 focus-visible:outline-[#397ea9]"
              >
                <span className="text-[#4a5f69]">{row.label}</span>
                <span className="flex items-center gap-1.5 font-bold text-[#1b2a31]">
                  {row.value}
                  <Image src="/onboarding/chevron.svg" alt="" width={16} height={16} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </OnboardingFrame>
    );
  }

  return <PatternBackdrop>{card}</PatternBackdrop>;
}
