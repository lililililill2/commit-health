import type { DailyRecord } from './daily-record';

export interface RecentDay {
  date: string;
  /** null when nothing was recorded that day. */
  value: number | null;
}

const DAY_MS = 86_400_000;
const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** The last `count` Korean days ending today, oldest first, with empty days kept as null. */
export function recentDays(record: Pick<DailyRecord, 'today' | 'days'>, count = 7): RecentDay[] {
  const values = new Map(record.days.map((day) => [day.date, day.value]));
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(record.today, index - count + 1);
    return { date, value: values.get(date) ?? null };
  });
}
