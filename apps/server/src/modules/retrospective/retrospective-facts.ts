/**
 * What the room character says when looking back: plain facts worked out here from the records,
 * so the AI only rewords them and never invents a number.
 */
export const PERIODS = ['day', 'week', 'month'] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_DAYS: Record<Period, number> = { day: 1, week: 7, month: 30 };

/** One Korean day of records; null means nothing was recorded for that kind. */
export interface DayRecord {
  date: string;
  /** Sleep that ended on this morning (the sleep record's date is the wake-up day). */
  sleepMinutes: number | null;
  condition: number | null;
  /** 0 on a day marked caffeine-free. */
  caffeineMg: number | null;
  /** Caffeine drunk at or after 15:00 in Korea. */
  lateCaffeine: boolean;
  /** Main meals (breakfast, lunch, dinner) with food in them. */
  meals: number;
  stretching: number;
  meditation: number;
  steps: number | null;
}

export interface Goals {
  sleepGoalMinutes: number;
  caffeineLimitMg: number;
  stretchingPerWeek: number;
  meditationPerWeek: number;
  stepsGoal: number;
}

type WatchKind =
  | 'late-caffeine'
  | 'caffeine-over'
  | 'sleep-short'
  | 'sleep-missing'
  | 'condition-drop'
  | 'meals'
  | 'meals-missing';

export interface Facts {
  period: Period;
  from: string;
  to: string;
  recordedDays: number;
  summary: string;
  /**
   * Said instead of a look back when there is nothing or too little (under half the days) to
   * go on: a friendly ask to keep recording, with no AI.
   */
  sparse: string[] | null;
  good: string[];
  /** Plain figures that are neither good nor bad, so the character has more to talk about. */
  notes: string[];
  watch: { kind: WatchKind; text: string }[];
  links: string[];
  suggestion: string;
}

const LATE_HOUR = 15;
/** Differences smaller than these are noise, not worth saying. */
const SLEEP_GAP = 20;
const CONDITION_GAP = 5;
const LINK_SLEEP_GAP = 30;
const LINK_CONDITION_GAP = 8;
/** A link needs at least this many days on each side. */
const LINK_MIN_DAYS = 3;

const mean = (values: number[]) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const present = <T>(values: (T | null)[]) => values.filter((value): value is T => value !== null);

/** True when anything at all was recorded that day. */
export const recordedDay = (day: DayRecord) =>
  day.sleepMinutes !== null ||
  day.condition !== null ||
  day.caffeineMg !== null ||
  day.meals > 0 ||
  day.stretching > 0 ||
  day.meditation > 0 ||
  day.steps !== null;

/** Days with records a period needs before it opens: any for a day, half for a week or month. */
export const neededDays = (period: Period) =>
  period === 'day' ? 1 : Math.ceil(PERIOD_DAYS[period] / 2);

export function formatMinutes(minutes: number) {
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (!hours) return `${rest}분`;
  return rest ? `${hours}시간 ${rest}분` : `${hours}시간`;
}

/** True when caffeine at this moment counts as late (15:00 or later in Korea). */
export const isLateCaffeine = (consumedAt: Date) =>
  new Date(consumedAt.getTime() + 9 * 3_600_000).getUTCHours() >= LATE_HOUR;

/**
 * Splits days on a test and compares a value between the two sides; null when either side has
 * too few days to say anything.
 */
function compare(
  days: DayRecord[],
  side: (day: DayRecord) => boolean | null,
  value: (day: DayRecord) => number | null,
) {
  const yes: number[] = [];
  const no: number[] = [];
  for (const day of days) {
    const group = side(day);
    const amount = value(day);
    if (group === null || amount === null) continue;
    (group ? yes : no).push(amount);
  }
  if (yes.length < LINK_MIN_DAYS || no.length < LINK_MIN_DAYS) return null;
  return mean(yes)! - mean(no)!;
}

const SUGGESTIONS: Record<WatchKind, string> = {
  'late-caffeine': '오늘은 오후 3시 이후 커피를 참아보는 건 어때요?',
  'caffeine-over': '오늘은 커피를 한 잔만 줄여보는 건 어때요?',
  'sleep-short': '오늘은 평소보다 30분 일찍 누워보는 건 어때요?',
  'sleep-missing': '오늘은 일어나면 잠 기록부터 남겨볼까요?',
  'condition-drop': '오늘은 명상 5분으로 잠깐 쉬어가는 건 어때요?',
  meals: '오늘은 먹은 끼니를 빠짐없이 기록해 볼까요?',
  'meals-missing': '오늘은 먹은 걸 한 끼라도 기록해 볼까요?',
};

/**
 * @param current the period's days, oldest first, ending yesterday
 * @param previous the same number of days just before it, for "than before"
 * @param nextMorningSleep sleep recorded the morning after each current day, for caffeine links
 * @param recent the last 30 days, so a single day can be compared with the user's usual
 */
export function buildFacts({
  period,
  current,
  previous,
  recent,
  nextMorningSleep,
  goals,
}: {
  period: Period;
  current: DayRecord[];
  previous: DayRecord[];
  recent: DayRecord[];
  nextMorningSleep: Map<string, number>;
  goals: Goals;
}): Facts {
  const from = current[0]?.date ?? '';
  const to = current.at(-1)?.date ?? '';
  const recordedDays = current.filter(recordedDay).length;
  const good: string[] = [];
  const notes: string[] = [];
  const watch: Facts['watch'] = [];
  const links: string[] = [];
  const single = period === 'day';
  const span = single ? '어제' : period === 'week' ? '지난 일주일' : '지난 한 달';
  const before = single ? '평소' : '그 전';
  const weeks = PERIOD_DAYS[period] / 7;

  if (!recordedDays) {
    return {
      period,
      from,
      to,
      recordedDays,
      summary: `${single ? '어제는' : `${span}은`} 기록이 없어서 돌아볼 이야기가 별로 없어요.`,
      sparse: [
        `${single ? '어제는' : `${span}은`} 남겨진 기록이 없어서 들려 드릴 이야기가 없어요.`,
        '괜찮아요, 오늘부터 하나씩 모아 보면 돼요.',
        '기록이 쌓이면 잘한 점이랑 신기한 발견을 찾아 드릴게요!',
      ],
      good,
      notes: [],
      watch: [{ kind: 'sleep-missing', text: '기록이 하나도 없어요.' }],
      links,
      suggestion: SUGGESTIONS['sleep-missing'],
    };
  }

  // Sleep
  const sleeps = present(current.map((day) => day.sleepMinutes));
  const sleep = mean(sleeps);
  const baseSleep = mean(present((single ? recent : previous).map((day) => day.sleepMinutes)));
  if (sleep === null) {
    watch.push({
      kind: 'sleep-missing',
      text: single ? '어제는 수면 기록이 없어요.' : `${span} 수면 기록이 없어요.`,
    });
  } else if (!single && sleeps.length < current.length / 2) {
    // An average over a few days says little, so only ask for more records.
    watch.push({ kind: 'sleep-missing', text: `수면 기록이 ${sleeps.length}일뿐이에요.` });
  } else {
    const label = single ? `${formatMinutes(sleep)} 잤어요` : `평균 ${formatMinutes(sleep)} 잤어요`;
    if (sleep >= goals.sleepGoalMinutes)
      good.push(`${label}. 목표 ${formatMinutes(goals.sleepGoalMinutes)}을 채웠어요.`);
    else if (goals.sleepGoalMinutes - sleep >= LINK_SLEEP_GAP)
      watch.push({
        kind: 'sleep-short',
        text: `${label}. 목표보다 ${formatMinutes(goals.sleepGoalMinutes - sleep)} 모자라요.`,
      });
    if (baseSleep !== null && Math.abs(sleep - baseSleep) >= SLEEP_GAP) {
      const gap = formatMinutes(Math.abs(sleep - baseSleep));
      if (sleep > baseSleep) good.push(`잠이 ${before}보다 ${gap} 늘었어요.`);
      else if (!watch.some((item) => item.kind === 'sleep-short'))
        watch.push({ kind: 'sleep-short', text: `잠이 ${before}보다 ${gap} 줄었어요.` });
    }
  }

  // Condition
  const condition = mean(present(current.map((day) => day.condition)));
  const baseCondition = mean(present((single ? recent : previous).map((day) => day.condition)));
  if (condition !== null)
    notes.push(`컨디션은 ${single ? '' : '평균 '}${Math.round(condition)}점이었어요.`);
  const conditionDays = current.filter((day) => day.condition !== null);
  if (!single && conditionDays.length >= LINK_MIN_DAYS) {
    const best = conditionDays.reduce((top, day) => (day.condition! > top.condition! ? day : top));
    const [, month, date] = best.date.split('-').map(Number);
    notes.push(`컨디션이 가장 좋았던 날은 ${month}월 ${date}일(${best.condition}점)이에요.`);
  }
  if (condition !== null && baseCondition !== null) {
    const gap = Math.round(condition - baseCondition);
    if (gap >= CONDITION_GAP) good.push(`컨디션이 ${before}보다 ${gap}점 좋았어요.`);
    else if (gap <= -CONDITION_GAP)
      watch.push({ kind: 'condition-drop', text: `컨디션이 ${before}보다 ${-gap}점 낮았어요.` });
  }

  // Caffeine
  const caffeineDays = current.filter((day) => day.caffeineMg !== null);
  const over = caffeineDays.filter((day) => day.caffeineMg! > goals.caffeineLimitMg).length;
  const late = current.filter((day) => day.lateCaffeine).length;
  if (late)
    watch.push({
      kind: 'late-caffeine',
      text: single
        ? '오후 3시 이후에 카페인을 마셨어요.'
        : `오후 3시 이후에 카페인을 마신 날이 ${late}일 있어요.`,
    });
  if (over)
    watch.push({
      kind: 'caffeine-over',
      text: single
        ? `카페인이 기준 ${goals.caffeineLimitMg}mg을 넘었어요.`
        : `카페인이 기준 ${goals.caffeineLimitMg}mg을 넘은 날이 ${over}일 있어요.`,
    });
  if (caffeineDays.length && !over && !late)
    good.push(`카페인은 기준 ${goals.caffeineLimitMg}mg 안으로 잘 지켰어요.`);
  const caffeine = mean(caffeineDays.map((day) => day.caffeineMg!));
  // Only caffeine-free days: "0mg on average" sounds odd, and the good point already says it.
  if (caffeine)
    notes.push(
      single
        ? `카페인은 ${Math.round(caffeine)}mg 마셨어요.`
        : `카페인은 기록한 날 평균 ${Math.round(caffeine)}mg 마셨어요.`,
    );

  // Stretching, meditation, steps
  const stretching = current.reduce((sum, day) => sum + day.stretching, 0);
  const meditation = current.reduce((sum, day) => sum + day.meditation, 0);
  if (single) {
    if (stretching) good.push('스트레칭도 했어요.');
    if (meditation) good.push('명상도 했어요.');
  } else {
    if (stretching >= Math.ceil(goals.stretchingPerWeek * weeks))
      good.push(`스트레칭을 ${stretching}번 해서 목표를 채웠어요.`);
    if (meditation >= Math.ceil(goals.meditationPerWeek * weeks))
      good.push(`명상을 ${meditation}번 해서 목표를 채웠어요.`);
  }
  if (!single) {
    const done = [
      stretching && !good.some((text) => text.startsWith('스트레칭')) && `스트레칭 ${stretching}번`,
      meditation && !good.some((text) => text.startsWith('명상')) && `명상 ${meditation}번`,
    ].filter(Boolean);
    if (done.length) notes.push(`${done.join(', ')} 했어요.`);
  }
  const stepDays = current.filter((day) => day.steps !== null);
  const steps = mean(stepDays.map((day) => day.steps!));
  if (steps !== null && !single)
    notes.push(`하루 평균 ${Math.round(steps).toLocaleString('ko-KR')}보 걸었어요.`);
  else if (steps !== null && !stepDays.some((day) => day.steps! >= goals.stepsGoal))
    notes.push(`${Math.round(steps).toLocaleString('ko-KR')}보 걸었어요.`);
  const stepGoalDays = stepDays.filter((day) => day.steps! >= goals.stepsGoal).length;
  if (single && stepGoalDays)
    good.push(`${current[0].steps!.toLocaleString('ko-KR')}보를 걸었어요.`);
  else if (!single && stepDays.length && stepGoalDays >= stepDays.length / 2)
    good.push(`걸음 목표를 ${stepGoalDays}일 채웠어요.`);

  // Meals: few records usually mean the user did not write them down, not that they skipped.
  const mealDays = current.filter((day) => day.meals > 0).length;
  if (!mealDays)
    watch.push({
      kind: 'meals-missing',
      text: single ? '어제는 식사 기록이 비어 있어요.' : `${span} 식사 기록이 비어 있어요.`,
    });
  else if (!single && mealDays < current.length / 2)
    watch.push({ kind: 'meals', text: `식사를 기록한 날이 ${mealDays}일이에요.` });

  // Links between records, only with enough days on both sides.
  if (!single) {
    const sleepCondition = compare(
      current,
      (day) => (day.sleepMinutes === null ? null : day.sleepMinutes >= goals.sleepGoalMinutes),
      (day) => day.condition,
    );
    if (sleepCondition !== null && sleepCondition >= LINK_CONDITION_GAP)
      links.push(`목표만큼 잔 날은 컨디션이 평균 ${Math.round(sleepCondition)}점 높았어요.`);
    const caffeineSleep = compare(
      current,
      (day) =>
        day.caffeineMg === null ? null : day.lateCaffeine || day.caffeineMg > goals.caffeineLimitMg,
      (day) => nextMorningSleep.get(day.date) ?? null,
    );
    if (caffeineSleep !== null && caffeineSleep <= -LINK_SLEEP_GAP)
      links.push(
        `카페인을 늦게 또는 많이 마신 다음 날은 잠이 평균 ${formatMinutes(-caffeineSleep)} 짧았어요.`,
      );
    const stepsCondition = compare(
      current,
      (day) => (day.steps === null ? null : day.steps >= goals.stepsGoal),
      (day) => day.condition,
    );
    if (stepsCondition !== null && stepsCondition >= LINK_CONDITION_GAP)
      links.push(`걸음 목표를 채운 날은 컨디션이 평균 ${Math.round(stepsCondition)}점 높았어요.`);
  }

  const summary = single ? '어제 하루를 돌아볼게요.' : `${span} 중 ${recordedDays}일을 기록했어요.`;
  const need = neededDays(period);
  const sparse =
    !single && recordedDays < need
      ? [
          `${span} 동안 ${recordedDays}일 기록해 주셨네요. 고마워요!`,
          '그런데 같이 돌아보기엔 아직 기록이 조금 모자라서, 이번엔 쉬어 갈게요.',
          `${need}일 이상 기록이 모이면 잘한 점이랑 신기한 발견을 찾아 드릴게요.`,
          '오늘 하나만 가볍게 남겨 볼까요? 천천히 같이 모아 봐요!',
        ]
      : null;
  const suggestion = watch.length
    ? SUGGESTIONS[watch[0].kind]
    : stretching === 0
      ? '오늘은 스트레칭 한 번 해보는 건 어때요?'
      : '지금처럼만 이어가면 충분해요!';
  return { period, from, to, recordedDays, summary, sparse, good, notes, watch, links, suggestion };
}

/** The lines shown when the AI is unavailable: the facts as they are, 3 to 6 lines. */
export function templateLines(facts: Facts) {
  if (facts.sparse) return facts.sparse;
  const lines = [facts.summary];
  if (facts.recordedDays) {
    if (facts.good[0]) lines.push(facts.good[0]);
    if (facts.good[1]) lines.push(facts.good[1]);
    if (facts.watch[0]) lines.push(facts.watch[0].text);
    if (facts.links[0]) lines.push(facts.links[0]);
  }
  lines.push(facts.suggestion);
  return lines.slice(0, 6);
}
