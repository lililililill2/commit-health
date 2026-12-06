import type { AgeGroup, ProfileGoals } from './profile';

export type GoalField = Exclude<keyof ProfileGoals, 'dailyRecordTarget'>;

/** Stepper limits; they match the server validation in the profile module. */
export const GOAL_LIMITS: Record<GoalField, { min: number; max: number; step: number }> = {
  sleepGoalMinutes: { min: 240, max: 720, step: 30 },
  caffeineLimitMg: { min: 0, max: 1000, step: 25 },
  stretchingPerWeek: { min: 0, max: 7, step: 1 },
  meditationPerWeek: { min: 0, max: 7, step: 1 },
  stepsGoal: { min: 1_000, max: 30_000, step: 500 },
};

/** Moves a goal one step up or down, staying inside its limits. */
export function stepGoal(field: GoalField, value: number, direction: 1 | -1) {
  const { min, max, step } = GOAL_LIMITS[field];
  return Math.min(max, Math.max(min, value + direction * step));
}

export const CAFFEINE_BASIS: Record<AgeGroup, string> = {
  TEEN: '청소년 기준 · 체중 1kg당 2.5mg',
  ADULT: '성인 기준 · 하루 최대 400mg',
};

/** Recommended sleep: 8–10 hours for teens, 7–9 hours for adults (AASM). */
export const SLEEP_RECOMMENDATION: Record<AgeGroup, string> = {
  TEEN: '권장 8~10시간',
  ADULT: '권장 7~9시간',
};

const KOREA_OFFSET_MS = 9 * 60 * 60 * 1_000;
const koreanDay = (date: Date) =>
  Date.parse(new Date(date.getTime() + KOREA_OFFSET_MS).toISOString().slice(0, 10));

/** "함께한 지 N일": the Korean day the profile was made counts as day 1. */
export function daysTogether(createdAt: string, now: Date) {
  return Math.max(1, (koreanDay(now) - koreanDay(new Date(createdAt))) / 86_400_000 + 1);
}
