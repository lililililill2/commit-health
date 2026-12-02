import type { AgeGroup, Avatar, ProfileGoals } from '@/entities/profile';

export type GoalField = Exclude<keyof ProfileGoals, 'dailyRecordTarget'>;

export interface OnboardingDraft extends ProfileGoals {
  nickname: string;
  ageGroup: AgeGroup | null;
  avatar: Avatar;
}

/** Stepper limits; they match the server validation in the profile module. */
export const GOAL_LIMITS: Record<GoalField, { min: number; max: number; step: number }> = {
  sleepGoalMinutes: { min: 240, max: 720, step: 30 },
  caffeineLimitMg: { min: 0, max: 1000, step: 25 },
  stretchingPerWeek: { min: 0, max: 7, step: 1 },
  meditationPerWeek: { min: 0, max: 7, step: 1 },
  stepsGoal: { min: 1_000, max: 30_000, step: 500 },
};

export const DEFAULT_GOALS: ProfileGoals = {
  dailyRecordTarget: 4,
  sleepGoalMinutes: 450,
  caffeineLimitMg: 125,
  stretchingPerWeek: 3,
  meditationPerWeek: 3,
  stepsGoal: 8_000,
};

/** Moves a goal one step up or down, staying inside its limits. */
export function stepGoal(field: GoalField, value: number, direction: 1 | -1) {
  const { min, max, step } = GOAL_LIMITS[field];
  return Math.min(max, Math.max(min, value + direction * step));
}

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
      typeof draft.avatar !== 'object'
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
