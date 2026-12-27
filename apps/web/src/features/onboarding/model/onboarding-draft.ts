import type { AgeGroup, Avatar, ProfileGoals } from '@/entities/profile';

export interface OnboardingDraft extends ProfileGoals {
  nickname: string;
  ageGroup: AgeGroup | null;
  avatar: Avatar;
}

export const DEFAULT_GOALS: ProfileGoals = {
  dailyRecordTarget: 4,
  sleepGoalMinutes: 450,
  caffeineLimitMg: 125,
  stretchingPerWeek: 3,
  meditationPerWeek: 3,
  stepsGoal: 8_000,
};

const GOAL_KEYS = Object.keys(DEFAULT_GOALS) as (keyof ProfileGoals)[];

export const ONBOARDING_STEPS = 6;

export interface StoredDraft {
  step: number;
  draft: OnboardingDraft;
}

const draftKey = (userId: string) => `commit-health:onboarding:${userId}`;

/** Restores an unfinished onboarding; anything malformed starts over. */
export function readStoredDraft(storage: Pick<Storage, 'getItem'>, userId: string) {
  try {
    const raw = storage.getItem(draftKey(userId));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<StoredDraft>;
    const step = value.step;
    const draft = value.draft;
    if (
      typeof step !== 'number' ||
      !Number.isInteger(step) ||
      step < 0 ||
      step > ONBOARDING_STEPS ||
      !draft ||
      typeof draft.nickname !== 'string' ||
      typeof draft.avatar !== 'object' ||
      draft.avatar === null ||
      ![null, 'TEEN', 'ADULT'].includes(draft.ageGroup) ||
      !GOAL_KEYS.every((key) => typeof draft[key] === 'number')
    )
      return null;
    return { step, draft } as StoredDraft;
  } catch {
    return null;
  }
}

export function writeStoredDraft(
  storage: Pick<Storage, 'setItem' | 'removeItem'>,
  userId: string,
  value: StoredDraft | null,
) {
  try {
    if (value) storage.setItem(draftKey(userId), JSON.stringify(value));
    else storage.removeItem(draftKey(userId));
  } catch {
    // Private mode or a full quota: onboarding still works, it just won't resume.
  }
}
