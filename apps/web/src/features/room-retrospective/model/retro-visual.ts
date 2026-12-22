/** One day of the period, as the server sends it for the charts. */
export interface RetroChartDay {
  date: string;
  sleepMinutes: number | null;
  condition: number | null;
  caffeineMg: number | null;
  lateCaffeine: boolean;
  meals: number;
  stretching: number;
  meditation: number;
  steps: number | null;
  /** Sleep the morning after, for caffeine. */
  nextSleepMinutes: number | null;
}

export interface RetroChart {
  days: RetroChartDay[];
  goals: { sleepMinutes: number; caffeineMg: number; steps: number };
  /** What the facts compare against: the 30 days before a day, or the week before a week. */
  usual: { sleepMinutes: number | null; condition: number | null };
}

export type VisualKind =
  | 'summary'
  | 'sleep'
  | 'condition'
  | 'caffeine'
  | 'steps'
  | 'activity'
  | 'meals'
  | 'link-sleep'
  | 'link-caffeine'
  | 'link-steps';

// A "discovery" line compares two kinds of days: "목표만큼 잔 날은 컨디션이 … 높았어요".
const LINK = /날은.*(높|낮|짧|길)/;
const TOPICS: [VisualKind, RegExp][] = [
  ['caffeine', /카페인|커피|mg/],
  ['steps', /걸음|\d보/],
  ['condition', /컨디션/],
  ['sleep', /잠|수면|잤|자며|자고|잔 /],
  ['activity', /스트레칭|명상/],
  ['meals', /식사|끼/],
  ['summary', /기록/],
];

/**
 * Which chart goes with a line the AI worded: the topic named first in it, or a comparison for
 * a discovery. A line about nothing in particular keeps the chart before it.
 */
export function visualFor(line: string, previous: VisualKind): VisualKind {
  if (LINK.test(line)) {
    if (/카페인|커피/.test(line)) return 'link-caffeine';
    if (/걸음/.test(line)) return 'link-steps';
    if (/잔 날|잠/.test(line)) return 'link-sleep';
  }
  let best: { kind: VisualKind; at: number } | null = null;
  for (const [kind, pattern] of TOPICS) {
    const at = line.search(pattern);
    if (at >= 0 && (!best || at < best.at)) best = { kind, at };
  }
  return best?.kind ?? previous;
}

const mean = (values: number[]) =>
  values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : null;

/** Averages a value on the two kinds of days a discovery compares; null on a side with no days. */
export function compareDays(
  days: RetroChartDay[],
  side: (day: RetroChartDay) => boolean | null,
  value: (day: RetroChartDay) => number | null,
) {
  const yes: number[] = [];
  const no: number[] = [];
  for (const day of days) {
    const group = side(day);
    const amount = value(day);
    if (group === null || amount === null) continue;
    (group ? yes : no).push(amount);
  }
  return { yes: mean(yes), no: mean(no) };
}

/** The two sides of each discovery chart, from the period's own days. */
export function linkSides(kind: VisualKind, chart: RetroChart) {
  const { days, goals } = chart;
  if (kind === 'link-sleep')
    return {
      labels: ['목표만큼 잔 날', '덜 잔 날'] as const,
      unit: 'score' as const,
      ...compareDays(
        days,
        (day) => (day.sleepMinutes === null ? null : day.sleepMinutes >= goals.sleepMinutes),
        (day) => day.condition,
      ),
    };
  if (kind === 'link-steps')
    return {
      labels: ['걸음 목표 채운 날', '못 채운 날'] as const,
      unit: 'score' as const,
      ...compareDays(
        days,
        (day) => (day.steps === null ? null : day.steps >= goals.steps),
        (day) => day.condition,
      ),
    };
  if (kind === 'link-caffeine')
    return {
      labels: ['늦게·많이 마신 다음 날', '그 밖의 날'] as const,
      unit: 'minutes' as const,
      ...compareDays(
        days,
        (day) =>
          day.caffeineMg === null ? null : day.lateCaffeine || day.caffeineMg > goals.caffeineMg,
        (day) => day.nextSleepMinutes,
      ),
    };
  return null;
}

export function formatMinutes(minutes: number) {
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (!hours) return `${rest}분`;
  return rest ? `${hours}시간 ${rest}분` : `${hours}시간`;
}
