/** The six records the user enters by hand; steps come from the phone and are not counted. */
export const COUNTED_RECORDS = [
  'sleep',
  'caffeine',
  'meal',
  'condition',
  'stretching',
  'meditation',
] as const;
export type CountedRecord = (typeof COUNTED_RECORDS)[number];

const DAY_MS = 86_400_000;
/** Weeks shown in the heatmap: the current week plus the 52 before it. */
export const HEATMAP_WEEKS = 53;
/** Averages on the detail cards use the last 7 Korean days, today included. */
export const RECENT_DAYS = 7;

const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);

export const addDays = (day: string, days: number) =>
  toDay(new Date(toDate(day).getTime() + days * DAY_MS));

/** Monday of the week containing `day` (weeks run Monday to Sunday). */
export function mondayOf(day: string) {
  const weekday = (toDate(day).getUTCDay() + 6) % 7;
  return addDays(day, -weekday);
}

/** First day of the heatmap: Monday, 52 weeks before the current week's Monday. */
export const heatmapStart = (today: string) => addDays(mondayOf(today), -7 * (HEATMAP_WEEKS - 1));

export const monthStart = (today: string) => `${today.slice(0, 8)}01`;

/** The 1st of the month before `today`'s month; graphs compare this month with that one. */
export function previousMonthStart(today: string) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return month === 1 ? `${year - 1}-12-01` : `${year}-${String(month - 1).padStart(2, '0')}-01`;
}

/** Records with a graph on the my page. */
export const DAILY_RECORDS = [
  'sleep',
  'condition',
  'meal',
  'caffeine',
  'stretching',
  'meditation',
  'steps',
] as const;
export type DailyRecord = (typeof DAILY_RECORDS)[number];

/**
 * Calories of one saved meal, or null when none of its food has a known value. A school lunch
 * repeats the whole meal's calories on every dish, so they are counted once.
 */
export function mealKcal(items: unknown): number | null {
  if (!Array.isArray(items)) return null;
  const foods = items as { energyKcal?: number | null; schoolMealKcal?: number | null }[];
  const known = foods.flatMap(({ energyKcal }) => (energyKcal == null ? [] : [energyKcal]));
  const school = foods.find(({ schoolMealKcal }) => schoolMealKcal != null)?.schoolMealKcal;
  if (school != null) known.push(school);
  return known.length ? known.reduce((sum, kcal) => sum + kcal, 0) : null;
}

/** Days in a row with at least one record, ending today (or yesterday while today is empty). */
export function recordStreak(recorded: ReadonlySet<string>, today: string) {
  let day = recorded.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (recorded.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

/** How many of the six records were made on each day, for days with at least one. */
export function dailyCounts(days: Record<CountedRecord, Iterable<string>>) {
  const counts = new Map<string, number>();
  for (const record of COUNTED_RECORDS)
    for (const day of new Set(days[record])) counts.set(day, (counts.get(day) ?? 0) + 1);
  return [...counts]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));
}

export function average(values: number[], digits = 0) {
  if (!values.length) return null;
  const scale = 10 ** digits;
  return (
    Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * scale) / scale
  );
}
