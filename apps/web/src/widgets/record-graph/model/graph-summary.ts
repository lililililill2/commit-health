import type { AgeGroup } from '@/entities/profile';
import type { DailyRecord, DailyRecordKind, DailyValue } from '@/entities/record-overview';

export interface GraphGoals {
  sleepGoalMinutes: number;
  caffeineLimitMg: number;
  stretchingPerWeek: number;
  stepsGoal: number;
}

export type InsightIcon = 'up' | 'down' | 'flag' | 'star';

export interface GraphSummary {
  /** "12월 · 하루 단위" */
  period: string;
  insight: { icon: InsightIcon; title: string; detail: string };
  stats: { label: string; value: string }[];
  /** This month's recorded days, oldest first. */
  days: DailyValue[];
  /** Every date of this month, from the 1st to today. */
  dates: string[];
}

const DAY_MS = 86_400_000;
const addDays = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const weekday = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
const mondayOf = (day: string) => addDays(day, -weekday(day));

export function formatMinutes(minutes: number) {
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (!hours) return `${rest}분`;
  return rest ? `${hours}시간 ${rest}분` : `${hours}시간`;
}

const number = (value: number) => Math.round(value).toLocaleString('ko-KR');
const monthDay = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8, 10))}일`;
const sum = (days: DailyValue[], pick: (day: DailyValue) => number = (day) => day.value) =>
  days.reduce((total, day) => total + pick(day), 0);
const mean = (days: DailyValue[]) => (days.length ? sum(days) / days.length : null);
const best = (days: DailyValue[]) =>
  days.reduce<DailyValue | null>((top, day) => (!top || day.value > top.value ? day : top), null);

/** Longest run of consecutive recorded days. */
export function longestStreak(days: DailyValue[]) {
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const { date } of days) {
    run = previous && addDays(previous, 1) === date ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  return longest;
}

const percentChange = (current: number | null, previous: number | null) =>
  current === null || previous === null || previous === 0
    ? null
    : // Round the size of the change so -62.5% reads as 63% less, like +62.5% reads as 63% more.
      Math.sign(current - previous) * Math.round(Math.abs((current - previous) / previous) * 100);

/**
 * Splits the data into this month and the same days of last month ("지난달 이맘때"), so an
 * early-month comparison is not made against a whole month.
 */
export function splitPeriods(record: DailyRecord) {
  const { today } = record;
  const monthStart = `${today.slice(0, 8)}01`;
  const dayOfMonth = Number(today.slice(8, 10));
  const current = record.days.filter((day) => day.date >= monthStart && day.date <= today);
  const previous = record.days.filter(
    (day) => day.date < monthStart && Number(day.date.slice(8, 10)) <= dayOfMonth,
  );
  const thisWeek = mondayOf(today);
  const lastWeek = addDays(thisWeek, -7);
  const dates: string[] = [];
  for (let date = monthStart; date <= today; date = addDays(date, 1)) dates.push(date);
  return {
    current,
    previous,
    dates,
    thisWeek: record.days.filter((day) => day.date >= thisWeek && day.date <= today),
    lastWeek: record.days.filter((day) => day.date >= lastWeek && day.date < thisWeek),
  };
}

export function summarizeGraph(
  kind: DailyRecordKind,
  record: DailyRecord,
  goals: GraphGoals,
): GraphSummary {
  const { current, previous, dates, thisWeek, lastWeek } = splitPeriods(record);
  const period = `${Number(record.today.slice(5, 7))}월 · 하루 단위`;
  const base = { period, days: current, dates };
  const average = mean(current);
  const top = best(current);
  const recorded = { label: '기록한 날', value: `${current.length}일` };

  switch (kind) {
    case 'sleep': {
      const week = mean(thisWeek);
      const before = mean(lastWeek);
      const diff = week !== null && before !== null ? Math.round(week - before) : null;
      return {
        ...base,
        insight: {
          icon: diff !== null && diff < 0 ? 'down' : 'up',
          title:
            diff === null
              ? `이번 달 평균 ${formatMinutes(average ?? 0)} 잤어요`
              : diff === 0
                ? '지난주와 비슷하게 잤어요'
                : `지난주보다 평균 ${formatMinutes(Math.abs(diff))} ${diff > 0 ? '더' : '덜'} 잤어요`,
          detail:
            average !== null && average < goals.sleepGoalMinutes
              ? `목표까지 ${formatMinutes(goals.sleepGoalMinutes - average)} 남았어요`
              : '목표 수면을 채우고 있어요',
        },
        stats: [
          { label: '평균 수면', value: formatMinutes(average ?? 0) },
          { label: '가장 길게 잔 날', value: formatMinutes(top?.value ?? 0) },
          recorded,
        ],
      };
    }
    case 'condition': {
      const week = mean(thisWeek);
      const before = mean(lastWeek);
      const diff = week !== null && before !== null ? Math.round(week - before) : null;
      return {
        ...base,
        insight: {
          icon: diff !== null && diff < 0 ? 'down' : 'up',
          title:
            diff === null
              ? `이번 달 평균 ${Math.round(average ?? 0)}점이에요`
              : diff === 0
                ? '이번 주 컨디션이 지난주와 비슷해요'
                : `이번 주 컨디션이 지난주보다 ${Math.abs(diff)}점 ${diff > 0 ? '올랐어요' : '내려갔어요'}`,
          detail: top ? `가장 좋았던 날은 ${monthDay(top.date)}이에요` : '',
        },
        stats: [
          { label: '평균 점수', value: `${Math.round(average ?? 0)}점` },
          { label: '가장 좋았던 날', value: `${top?.value ?? 0}점` },
          recorded,
        ],
      };
    }
    case 'meal': {
      const change = percentChange(average, mean(previous));
      return {
        ...base,
        insight: {
          icon: change === null ? 'star' : change < 0 ? 'down' : 'up',
          title:
            change === null
              ? `이번 달 하루 평균 ${number(average ?? 0)}kcal 먹었어요`
              : change === 0
                ? '지난달 이맘때와 비슷하게 먹었어요'
                : `지난달 이맘때보다 ${Math.abs(change)}% ${change > 0 ? '더' : '덜'} 먹었어요`,
          detail: '칼로리를 모르는 음식은 빼고 더했어요',
        },
        stats: [
          { label: '하루 평균', value: `${number(average ?? 0)}kcal` },
          { label: '가장 많이 먹은 날', value: `${number(top?.value ?? 0)}kcal` },
          recorded,
        ],
      };
    }
    case 'caffeine': {
      const over = current.filter((day) => day.value > goals.caffeineLimitMg).length;
      const change = percentChange(average, mean(previous));
      return {
        ...base,
        insight: {
          icon: change !== null && change > 0 ? 'up' : 'down',
          title:
            change === null
              ? `이번 달 하루 평균 ${number(average ?? 0)}mg 마셨어요`
              : change === 0
                ? '지난달 이맘때와 비슷하게 마셨어요'
                : change < 0
                  ? `지난달 이맘때보다 카페인을 ${-change}% 줄였어요`
                  : `지난달 이맘때보다 카페인이 ${change}% 늘었어요`,
          detail: over
            ? `한도 ${goals.caffeineLimitMg}mg을 넘긴 날은 ${over}일이에요`
            : `한도 ${goals.caffeineLimitMg}mg을 넘긴 날이 없어요`,
        },
        stats: [
          { label: '하루 평균', value: `${number(average ?? 0)}mg` },
          { label: '한도 넘긴 날', value: `${over}일` },
          { label: '이번 달 총', value: `${number(sum(current))}mg` },
        ],
      };
    }
    case 'stretching': {
      const month = sum(current);
      const week = sum(thisWeek);
      const left = goals.stretchingPerWeek - week;
      const diff = previous.length ? month - sum(previous) : null;
      return {
        ...base,
        insight: {
          icon: 'flag',
          title:
            left > 0 ? `이번 주 ${left}번만 더 하면 목표 달성이에요` : '이번 주 목표를 달성했어요',
          detail:
            diff === null
              ? `이번 달 ${month}번 했어요`
              : diff === 0
                ? `이번 달 ${month}번, 지난달 이맘때와 같아요`
                : `이번 달 ${month}번, 지난달 이맘때보다 ${Math.abs(diff)}번 ${diff > 0 ? '더' : '덜'} 했어요`,
        },
        stats: [
          { label: '이번 달', value: `${month}회` },
          { label: '이번 주', value: `${week} / ${goals.stretchingPerWeek}회` },
          { label: '최장 연속', value: `${longestStreak(current)}일` },
        ],
      };
    }
    case 'meditation': {
      const sessions = sum(current, (day) => day.count ?? 1);
      const minutes = sum(current);
      const diff = previous.length ? sessions - sum(previous, (day) => day.count ?? 1) : null;
      return {
        ...base,
        insight: {
          icon: diff !== null && diff < 0 ? 'down' : 'up',
          title:
            diff === null
              ? `이번 달 ${sessions}번 명상했어요`
              : diff === 0
                ? '지난달 이맘때만큼 명상했어요'
                : `지난달 이맘때보다 명상을 ${Math.abs(diff)}번 ${diff > 0 ? '더' : '덜'} 했어요`,
          detail: sessions ? `한 번에 평균 ${Math.round(minutes / sessions)}분씩 했어요` : '',
        },
        stats: [
          { label: '이번 달', value: `${sessions}회` },
          { label: '총 명상 시간', value: `${number(minutes)}분` },
          { label: '최장 연속', value: `${longestStreak(current)}일` },
        ],
      };
    }
    case 'steps': {
      const change = percentChange(average, mean(previous));
      const km = sum(current, (day) => day.distanceMeters ?? 0) / 1000;
      const reached = current.filter((day) => day.value >= goals.stepsGoal).length;
      return {
        ...base,
        insight: {
          icon: change !== null && change < 0 ? 'down' : 'up',
          title:
            change === null
              ? `이번 달 하루 평균 ${number(average ?? 0)}보 걸었어요`
              : change === 0
                ? '지난달 이맘때만큼 걸었어요'
                : `지난달 이맘때보다 ${Math.abs(change)}% ${change > 0 ? '더' : '덜'} 걸었어요`,
          detail: `이번 달 ${km.toFixed(1)}km를 걸었어요`,
        },
        stats: [
          { label: '하루 평균', value: `${number(average ?? 0)}보` },
          { label: '이번 달 이동거리', value: `${km.toFixed(1)}km` },
          { label: '목표 달성한 날', value: `${reached}일` },
        ],
      };
    }
  }
}

interface PeerAverage {
  value: number;
  source: string;
}

/**
 * What people of each age group usually record, from Korean national surveys. Only records with
 * a published average per age group are listed; the others show no peer line.
 */
export const PEER_AVERAGE: Partial<Record<DailyRecordKind, Record<AgeGroup, PeerAverage>>> = {
  sleep: {
    // Weekday sleep of middle and high school students: boys 6.6 h, girls 5.9 h, averaged.
    TEEN: { value: 375, source: '질병관리청 청소년건강행태조사(2025), 주중 평균' },
    // Average daily sleep of adults, 6.8 h.
    ADULT: { value: 408, source: '국민건강영양조사(2019) 분석 연구' },
  },
  caffeine: {
    TEEN: { value: 16, source: '식품의약품안전처(2015~2017 섭취량 평가)' },
    ADULT: { value: 78, source: '식품의약품안전처(2015~2017 섭취량 평가)' },
  },
};

/** Recommended sleep range in minutes: 8–10 h for teens, 7–9 h for adults (AASM). */
const SLEEP_RANGE: Record<AgeGroup, { min: number; max: number }> = {
  TEEN: { min: 480, max: 600 },
  ADULT: { min: 420, max: 540 },
};

const AGE_LABEL: Record<AgeGroup, string> = { TEEN: '청소년', ADULT: '성인' };

export interface PeerComparison {
  /** The dashed line on the chart. */
  line: { value: number; label: string };
  feedback: string;
  source: string;
}

const hours = (minutes: number) => minutes / 60;

/** The peer line and a sentence comparing this month's average with it, or null if none applies. */
export function peerComparison(
  kind: DailyRecordKind,
  ageGroup: AgeGroup,
  average: number | null,
): PeerComparison | null {
  const peer = PEER_AVERAGE[kind]?.[ageGroup];
  if (!peer) return null;
  const who = AGE_LABEL[ageGroup];

  if (kind === 'sleep') {
    const line = { value: peer.value, label: `${who} 평균 ${formatMinutes(peer.value)}` };
    const range = SLEEP_RANGE[ageGroup];
    const rangeText = `권장 ${hours(range.min)}~${hours(range.max)}시간`;
    if (average === null) return { line, feedback: '', source: peer.source };
    const diff = Math.round(average - peer.value);
    const compared =
      Math.abs(diff) < 15
        ? `${who} 평균만큼 자고 있어요.`
        : `${who} 평균보다 하루 ${formatMinutes(Math.abs(diff))} ${diff > 0 ? '더' : '덜'} 자요.`;
    const advice =
      average < range.min
        ? `${rangeText}까지 ${formatMinutes(range.min - average)} 더 필요해요.`
        : average > range.max
          ? `${rangeText}보다 길게 자고 있어요. 낮에 피곤하다면 수면의 질도 살펴보세요.`
          : `${rangeText} 안에 들어와 있어요.`;
    return { line, feedback: `${compared} ${advice}`, source: peer.source };
  }

  const line = { value: peer.value, label: `${who} 평균 ${peer.value}mg` };
  if (average === null) return { line, feedback: '', source: peer.source };
  const diff = Math.round(average - peer.value);
  const feedback =
    Math.abs(diff) < 5
      ? `${who} 평균과 비슷하게 마셔요.`
      : diff > 0
        ? `${who} 평균보다 하루 ${diff}mg 더 마셔요.${average >= peer.value * 2 ? ' 오후에는 디카페인으로 바꿔 보는 건 어때요?' : ''}`
        : `${who} 평균보다 하루 ${-diff}mg 적게 마셔요.`;
  return { line, feedback, source: peer.source };
}
