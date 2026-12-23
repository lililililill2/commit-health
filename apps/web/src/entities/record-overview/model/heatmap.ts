export interface DayCount {
  date: string;
  /** How many of the six hand-entered records were made that day (steps excluded). */
  count: number;
}

/** 0 = empty, 1 = 1–2 records, 2 = 3–4, 3 = 5–6. */
export type HeatLevel = 0 | 1 | 2 | 3;

export function heatLevel(count: number): HeatLevel {
  if (count <= 0) return 0;
  if (count <= 2) return 1;
  if (count <= 4) return 2;
  return 3;
}

export interface HeatCell {
  date: string;
  count: number;
  level: HeatLevel;
  /** Days after today stay blank in the current week. */
  future: boolean;
}

export interface HeatWeek {
  /** "3월" on the week that contains the 1st of a month. */
  month: string | null;
  days: HeatCell[];
}

const DAY_MS = 86_400_000;
const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** Lays the year out in Monday-to-Sunday columns, starting from the server's `from` Monday. */
export function buildHeatmap(from: string, today: string, days: DayCount[]): HeatWeek[] {
  const counts = new Map(days.map((day) => [day.date, day.count]));
  const weeks: HeatWeek[] = [];
  for (let start = from; start <= today; start = addDays(start, 7)) {
    const cells = Array.from({ length: 7 }, (_, index): HeatCell => {
      const date = addDays(start, index);
      const count = counts.get(date) ?? 0;
      return { date, count, level: heatLevel(count), future: date > today };
    });
    const first = cells.find((cell) => cell.date.endsWith('-01'));
    weeks.push({ month: first ? `${Number(first.date.slice(5, 7))}월` : null, days: cells });
  }
  return weeks;
}

/** Every day of today's month, and how many weekdays (Monday first) come before the 1st. */
export function buildMonth(today: string, days: DayCount[]): { offset: number; cells: HeatCell[] } {
  const counts = new Map(days.map((day) => [day.date, day.count]));
  const first = `${today.slice(0, 8)}01`;
  const cells: HeatCell[] = [];
  for (let date = first; date.slice(0, 7) === today.slice(0, 7); date = addDays(date, 1)) {
    const count = counts.get(date) ?? 0;
    cells.push({ date, count, level: heatLevel(count), future: date > today });
  }
  return { offset: (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7, cells };
}
