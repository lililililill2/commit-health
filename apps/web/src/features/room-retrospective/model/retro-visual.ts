/** One day of the period, as the server sends it for the charts. */
export interface RetroChartDay {
  date: string;
  sleepMinutes: number | null;
  condition: number | null;
  caffeineMg: number | null;
  meals: number;
  /** Calories of the day, snacks included; null when no food had a known value. */
  mealKcal?: number | null;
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
  /** The two sides of each discovery the lines talk about, worked out on the server. */
  links?: RetroLink[];
}

export interface RetroLink {
  kind: 'sleep' | 'caffeine' | 'steps' | 'activity';
  labels: [string, string];
  yes: number;
  no: number;
  unit: 'score' | 'minutes';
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
  | 'link-steps'
  | 'link-activity';

// A "discovery" line compares two kinds of days: "목표만큼 잔 날은 컨디션이 … 높았어요".
const LINK = /(날은|날엔|날에는|날이면).*(높|낮|짧|길|좋|올라|떨어)/;
const TOPICS: [VisualKind, RegExp][] = [
  ['caffeine', /카페인|커피|mg/],
  ['steps', /걸음|\d보/],
  ['condition', /컨디션/],
  ['sleep', /잠|수면|잤|자며|자고|잔 /],
  ['activity', /스트레칭|명상/],
  ['meals', /식사|끼|kcal|칼로리/],
  ['summary', /기록/],
];

/**
 * Which chart goes with a line the AI worded: the topic named first in it, or a comparison for
 * a discovery. A line about nothing in particular keeps the chart before it.
 */
export function visualFor(line: string, previous: VisualKind): VisualKind {
  if (LINK.test(line)) {
    if (/카페인|커피/.test(line)) return 'link-caffeine';
    if (/걸음|걸은|\d보/.test(line)) return 'link-steps';
    if (/스트레칭|명상/.test(line)) return 'link-activity';
    if (/잔 날|잠/.test(line)) return 'link-sleep';
  }
  let best: { kind: VisualKind; at: number } | null = null;
  for (const [kind, pattern] of TOPICS) {
    const at = line.search(pattern);
    if (at >= 0 && (!best || at < best.at)) best = { kind, at };
  }
  return best?.kind ?? previous;
}

/** The discovery a chart kind shows, if the lines had one. */
export function linkFor(kind: VisualKind, chart: RetroChart) {
  if (!kind.startsWith('link-')) return null;
  return chart.links?.find((link) => `link-${link.kind}` === kind) ?? null;
}

export function formatMinutes(minutes: number) {
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (!hours) return `${rest}분`;
  return rest ? `${hours}시간 ${rest}분` : `${hours}시간`;
}
