/**
 * What the room character says when looking back: plain facts worked out here from the records,
 * so the AI only rewords them and never invents a number.
 */
export const PERIODS = ['day', 'week'] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_DAYS: Record<Period, number> = { day: 1, week: 7 };

/** One Korean day of records; null means nothing was recorded for that kind. */
export interface DayRecord {
  date: string;
  /** Sleep that ended on this morning (the sleep record's date is the wake-up day). */
  sleepMinutes: number | null;
  condition: number | null;
  /** 0 on a day marked caffeine-free. */
  caffeineMg: number | null;
  /** Main meals (breakfast, lunch, dinner) with food in them. */
  meals: number;
  /** Calories of the whole day, snacks included; null when no food had a known value. */
  mealKcal: number | null;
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
  'caffeine-over' | 'sleep-short' | 'sleep-missing' | 'condition-drop' | 'meals' | 'meals-missing';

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
  /** `told` marks a concern another sentence already covers. */
  watch: { kind: WatchKind; text: string; told?: boolean }[];
  links: Link[];
  /** Sleep and condition both changed, whether together or against each other, in one sentence. */
  together: string | null;
  suggestion: string;
  /** Set when few records were made: said last, asking for the kinds that are missing. */
  few: string | null;
}

export type LinkKind = 'sleep' | 'caffeine' | 'steps' | 'activity';

/** A discovery: how one record went with another, and the two kinds of days behind it. */
export interface Link {
  kind: LinkKind;
  text: string;
  /** Why it may be so, always as a guess. */
  reason: string;
  /** The two kinds of days compared, for the room's chart. */
  labels: [string, string];
  yes: number;
  no: number;
  unit: 'score' | 'minutes';
}

/** Differences smaller than these are noise, not worth saying. */
const SLEEP_GAP = 20;
const CONDITION_GAP = 5;
const LINK_SLEEP_GAP = 30;
const LINK_CONDITION_GAP = 8;
/** A link needs at least this many days on each side: within a week, and within the last month. */
const LINK_MIN_DAYS = 3;
const MONTH_LINK_MIN_DAYS = 5;
const MAX_LINKS = 3;
/** With this many kinds of records or fewer, the character says there is not much to go on. */
const FEW_KINDS = 2;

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

/** Days with records a period needs before it opens: any for a day, half for a week. */
export const neededDays = (period: Period) =>
  period === 'day' ? 1 : Math.ceil(PERIOD_DAYS[period] / 2);

export function formatMinutes(minutes: number) {
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (!hours) return `${rest}분`;
  return rest ? `${hours}시간 ${rest}분` : `${hours}시간`;
}

/**
 * Splits days on a test and compares a value between the two sides; null when either side has
 * too few days to say anything.
 */
function compare(
  days: DayRecord[],
  side: (day: DayRecord) => boolean | null,
  value: (day: DayRecord) => number | null,
  minDays = LINK_MIN_DAYS,
) {
  const yes: number[] = [];
  const no: number[] = [];
  for (const day of days) {
    const group = side(day);
    const amount = value(day);
    if (group === null || amount === null) continue;
    (group ? yes : no).push(amount);
  }
  if (yes.length < minDays || no.length < minDays) return null;
  return { yes: Math.round(mean(yes)!), no: Math.round(mean(no)!) };
}

type Side = (day: DayRecord) => boolean | null;
type Value = (day: DayRecord) => number | null;
type FoundLink = Link & { side: Side; value: Value };

/**
 * How records went together over some days: sleep, steps or stretching with condition, and
 * caffeine with the next night's sleep. Only clear differences are kept; with nothing clear,
 * nothing is said. One against common sense is told too, as the surprise it is.
 */
function findLinks(
  days: DayRecord[],
  nextMorningSleep: Map<string, number>,
  goals: Goals,
  minDays: number,
): FoundLink[] {
  const found: FoundLink[] = [];
  const condition: Value = (day) => day.condition;
  const nextSleep: Value = (day) => nextMorningSleep.get(day.date) ?? null;
  const add = (
    link: Pick<Link, 'kind' | 'labels' | 'unit'> & { side: Side; value: Value },
    minGap: number,
    tell: (gap: number, higher: boolean) => [text: string, reason: string],
  ) => {
    const result = compare(days, link.side, link.value, minDays);
    if (!result || Math.abs(result.yes - result.no) < minGap) return;
    const [text, reason] = tell(Math.abs(result.yes - result.no), result.yes > result.no);
    found.push({ ...link, ...result, text, reason });
  };

  add(
    {
      kind: 'sleep',
      labels: ['목표만큼 잔 날', '덜 잔 날'],
      unit: 'score',
      side: (day) =>
        day.sleepMinutes === null ? null : day.sleepMinutes >= goals.sleepGoalMinutes,
      value: condition,
    },
    LINK_CONDITION_GAP,
    (gap, higher) =>
      higher
        ? [
            `목표만큼 잔 날은 덜 잔 날보다 컨디션이 평균 ${gap}점 높았어요.`,
            '푹 자는 게 힘이 되나 봐요.',
          ]
        : [
            `신기하게도 덜 잔 날은 목표만큼 잔 날보다 컨디션이 평균 ${gap}점 높았어요.`,
            '오래 자는 것만이 답은 아닌가 봐요.',
          ],
  );

  const tellCaffeine =
    (lead: string) =>
    (gap: number, longer: boolean): [string, string] =>
      longer
        ? [
            `신기하게도 ${lead} 오히려 잠이 평균 ${formatMinutes(gap)} 길었어요.`,
            '카페인을 잘 견디는 편인가 봐요.',
          ]
        : [`${lead} 잠이 평균 ${formatMinutes(gap)} 짧았어요.`, '카페인이 잠에 영향을 주나 봐요.'];
  add(
    {
      kind: 'caffeine',
      labels: ['많이 마신 다음 날', '그 밖의 날'],
      unit: 'minutes',
      side: (day) => (day.caffeineMg === null ? null : day.caffeineMg > goals.caffeineLimitMg),
      value: nextSleep,
    },
    LINK_SLEEP_GAP,
    tellCaffeine('카페인을 기준보다 많이 마신 다음 날은'),
  );
  if (!found.some((link) => link.kind === 'caffeine'))
    add(
      {
        kind: 'caffeine',
        labels: ['마신 다음 날', '안 마신 다음 날'],
        unit: 'minutes',
        side: (day) => (day.caffeineMg === null ? null : day.caffeineMg > 0),
        value: nextSleep,
      },
      LINK_SLEEP_GAP,
      tellCaffeine('카페인을 마신 다음 날은 안 마신 날보다'),
    );

  add(
    {
      kind: 'steps',
      labels: ['걸음 목표 채운 날', '못 채운 날'],
      unit: 'score',
      side: (day) => (day.steps === null ? null : day.steps >= goals.stepsGoal),
      value: condition,
    },
    LINK_CONDITION_GAP,
    (gap, higher) =>
      higher
        ? [
            `걸음 목표를 채운 날은 컨디션이 평균 ${gap}점 높았어요.`,
            '많이 걸으면 몸이 가벼워지나 봐요.',
          ]
        : [
            `신기하게도 걸음 목표를 채운 날은 컨디션이 평균 ${gap}점 낮았어요.`,
            '많이 걸은 날은 조금 지쳤나 봐요.',
          ],
  );
  add(
    {
      kind: 'activity',
      labels: ['스트레칭·명상 한 날', '안 한 날'],
      unit: 'score',
      side: (day) => (recordedDay(day) ? day.stretching + day.meditation > 0 : null),
      value: condition,
    },
    LINK_CONDITION_GAP,
    (gap, higher) =>
      higher
        ? [
            `스트레칭이나 명상을 한 날은 컨디션이 평균 ${gap}점 높았어요.`,
            '잠깐 몸과 마음을 푸는 게 도움이 되나 봐요.',
          ]
        : [
            `신기하게도 스트레칭이나 명상을 한 날은 컨디션이 평균 ${gap}점 낮았어요.`,
            '몸이 무거운 날에 더 챙겼나 봐요.',
          ],
  );
  return found;
}

/** Whether a day went the way a link says; null when unclear, or a record is missing. */
function followed(link: FoundLink, day: DayRecord) {
  const side = link.side(day);
  const value = link.value(day);
  if (side === null || value === null) return null;
  const own = Math.abs(value - (side ? link.yes : link.no));
  const other = Math.abs(value - (side ? link.no : link.yes));
  // Clearly nearer one side; around the middle says nothing.
  if (own * 2 <= other) return true;
  return other * 2 <= own ? false : null;
}

/** Nights of long sleep in spite of the caffeine, when caffeine usually shortened it. */
function sleptAnyway(link: FoundLink, days: DayRecord[]) {
  if (link.kind !== 'caffeine' || link.yes >= link.no) return 0;
  return days.filter((day) => link.side(day) && (link.value(day) ?? 0) >= link.no).length;
}

const SUGGESTIONS: Record<WatchKind, string> = {
  'caffeine-over': '오늘은 카페인을 조금만 줄여보는 건 어때요?',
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
  const links: Link[] = [];
  let together: string | null = null;
  const single = period === 'day';
  const span = single ? '어제' : '지난 일주일';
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
      together,
      suggestion: SUGGESTIONS['sleep-missing'],
      few: null,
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
    // Just under the goal is neither good nor bad, but still worth a word.
    else notes.push(`${label}.`);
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
    // On a week of much the same scores no day stands out.
    if (best.condition! - condition! >= CONDITION_GAP)
      notes.push(`컨디션이 가장 좋았던 날은 ${month}월 ${date}일(${best.condition}점)이에요.`);
  }
  if (condition !== null && baseCondition !== null) {
    const gap = Math.round(condition - baseCondition);
    if (gap >= CONDITION_GAP) good.push(`컨디션이 ${before}보다 ${gap}점 좋았어요.`);
    else if (gap <= -CONDITION_GAP)
      watch.push({ kind: 'condition-drop', text: `컨디션이 ${before}보다 ${-gap}점 낮았어요.` });
    // Sleep and condition both moved: tie them in one sentence, also when they disagree.
    const slept = sleep !== null && baseSleep !== null ? sleep - baseSleep : 0;
    if (Math.abs(slept) >= SLEEP_GAP && Math.abs(gap) >= CONDITION_GAP) {
      const change = formatMinutes(Math.abs(slept));
      if (slept > 0)
        together =
          gap > 0
            ? `잠이 ${before}보다 ${change} 늘었는데, 컨디션도 ${gap}점 올랐어요. 푹 잔 덕분인가 봐요.`
            : `잠은 ${before}보다 ${change} 늘었는데, 컨디션은 오히려 ${-gap}점 낮았어요. 많이 잔다고 늘 개운한 건 아닌가 봐요.`;
      else
        together =
          gap > 0
            ? `잠은 ${before}보다 ${change} 줄었는데, 컨디션은 오히려 ${gap}점 올랐어요. 짧아도 잘 잤나 봐요.`
            : `잠이 ${before}보다 ${change} 줄었고, 컨디션도 ${-gap}점 낮았어요. 잠이 모자랐나 봐요.`;
      const rest = good.filter((text) => !text.startsWith('잠이') && !text.startsWith('컨디션이'));
      good.splice(0, good.length, ...rest);
      for (const item of watch)
        if (item.kind === 'condition-drop' || item.text.startsWith('잠이')) item.told = true;
    }
  }

  // Caffeine
  const caffeineDays = current.filter((day) => day.caffeineMg !== null);
  const over = caffeineDays.filter((day) => day.caffeineMg! > goals.caffeineLimitMg).length;
  // That night's sleep, known once this morning's is recorded.
  const night = single ? nextMorningSleep.get(to) : undefined;
  const overSingle =
    night !== undefined && night >= goals.sleepGoalMinutes
      ? `카페인이 기준 ${goals.caffeineLimitMg}mg을 넘었는데도, 그날 밤엔 ${formatMinutes(night)}이나 잤어요. 그래도 매일 그렇진 않을 수 있어요.`
      : `카페인이 기준 ${goals.caffeineLimitMg}mg을 넘었어요.`;
  if (over)
    watch.push({
      kind: 'caffeine-over',
      text: single
        ? overSingle
        : `카페인이 기준 ${goals.caffeineLimitMg}mg을 넘은 날이 ${over}일 있어요.`,
    });
  if (caffeineDays.length && !over)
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
  const kcal = mean(current.flatMap((day) => (day.mealKcal === null ? [] : [day.mealKcal])));
  if (!mealDays)
    watch.push({
      kind: 'meals-missing',
      text: single ? '어제는 식사 기록이 비어 있어요.' : `${span} 식사 기록이 비어 있어요.`,
    });
  else if (!single && mealDays < current.length / 2)
    watch.push({ kind: 'meals', text: `식사를 기록한 날이 ${mealDays}일이에요.` });
  else if (kcal !== null)
    notes.push(
      `식사는 ${single ? '' : '하루 평균 '}약 ${Math.round(kcal).toLocaleString('ko-KR')}kcal 먹었어요.`,
    );
  // No food with known calories: the number of meals is all there is to tell.
  else if (!single) notes.push(`식사는 ${mealDays}일 기록했어요.`);
  else
    notes.push(
      current[0].meals >= 3
        ? `식사는 ${current[0].meals}끼 모두 챙겼어요.`
        : `식사는 ${current[0].meals}끼 기록했어요.`,
    );

  // Links between records: the week's own first, then the last month's for what the week
  // cannot show (a single day never can). Only with enough days on both sides.
  const strip = ({ kind, text, reason, labels, yes, no, unit }: Link): Link => ({
    kind,
    text,
    reason,
    labels,
    yes,
    no,
    unit,
  });
  // Not every day follows the pattern, and saying so keeps it honest.
  const withExceptions = (link: FoundLink, days: DayRecord[]): FoundLink => {
    const count = sleptAnyway(link, days);
    return count ? { ...link, reason: `그래도 그중 ${count}일은 푹 잤어요.` } : link;
  };
  if (!single)
    for (const link of findLinks(current, nextMorningSleep, goals, LINK_MIN_DAYS))
      links.push(strip(withExceptions(link, current)));
  const month = [...recent.filter((day) => day.date < from), ...current];
  // Caffeine last, so it leads into the concern and the next step, which are often about it.
  const caffeineLast = (a: Link, b: Link) =>
    Number(a.kind === 'caffeine') - Number(b.kind === 'caffeine');
  const monthLinks = findLinks(month, nextMorningSleep, goals, MONTH_LINK_MIN_DAYS);
  for (const link of monthLinks.sort(caffeineLast)) {
    if (links.some((item) => item.kind === link.kind)) continue;
    // The month is named once.
    const first = !links.some((item) => item.text.startsWith('최근 한 달'));
    const lead = first ? '최근 한 달을 보면' : '그리고';
    // Yesterday next to the pattern: one more such day (said once), or a day that went otherwise.
    const fits = single ? followed(link, current[0]) : null;
    const text = `${lead} ${link.text}`;
    if (fits === false) links.push(strip({ ...link, text, reason: '그런데 어제는 달랐어요.' }));
    else if (fits && first && link.side(current[0]))
      links.push(strip({ ...link, text: `${text} 어제도 그런 날이었어요.` }));
    else links.push(strip(single ? { ...link, text } : withExceptions({ ...link, text }, month)));
  }
  links.splice(MAX_LINKS);

  const need = neededDays(period);
  // Steps arrive on their own, so only what the user wrote down counts here.
  const kinds: [name: string, made: boolean][] = [
    ['수면', sleeps.length > 0],
    ['컨디션', condition !== null],
    ['식사', mealDays > 0],
    ['카페인', caffeineDays.length > 0],
    ['스트레칭', stretching > 0],
    ['명상', meditation > 0],
  ];
  const missing = kinds.filter(([, made]) => !made).map(([name]) => name);
  const writtenDays = current.filter((day) => recordedDay({ ...day, steps: null })).length;
  const few =
    kinds.length - missing.length <= FEW_KINDS || writtenDays < need
      ? `오늘 ${missing.length ? `${missing.slice(0, 2).join(', ')} 기록도` : '기록도'} 남겨 주면 다음엔 더 많이 들려 드릴게요!`
      : null;
  const summary = single
    ? few
      ? '어제는 기록이 많이 없어서, 남겨 주신 것만 돌아볼게요.'
      : '어제 하루를 돌아볼게요.'
    : few
      ? `${span}은 기록이 많이 없어서, 남겨 주신 ${recordedDays}일만 돌아볼게요.`
      : `${span} 중 ${recordedDays}일을 기록했어요.`;
  const sparse =
    !single && recordedDays < need
      ? [
          `${span} 동안 ${recordedDays}일 기록해 주셨네요. 고마워요!`,
          '그런데 같이 돌아보기엔 아직 기록이 조금 모자라서, 이번엔 쉬어 갈게요.',
          `${need}일 이상 기록이 모이면 잘한 점이랑 신기한 발견을 찾아 드릴게요.`,
          '오늘 하나만 가볍게 남겨 볼까요? 천천히 같이 모아 봐요!',
        ]
      : null;
  // For the concern said just before it, or one already told with something else.
  const concern = watch.find((item) => !item.told) ?? watch[0];
  const suggestion = concern
    ? SUGGESTIONS[concern.kind]
    : stretching === 0
      ? '오늘은 스트레칭 한 번 해보는 건 어때요?'
      : '지금처럼만 이어가면 충분해요!';
  return {
    period,
    from,
    to,
    recordedDays,
    summary,
    sparse,
    good,
    notes,
    watch,
    links,
    together,
    suggestion,
    few,
  };
}

/**
 * The look back in order, one text per line: what went well, how records went together, then one
 * concern with a next step for it.
 */
export function storyOf(facts: Facts): string[] {
  const { good, notes, links, together, watch, few } = facts;
  const say = (texts: (string | undefined)[]) => texts.filter(Boolean).join(' ');
  const starts = (items: string[], word: string) => items.find((text) => text.startsWith(word));
  const plain = [
    say([[...good, ...notes].find((text) => text.includes('잤어요')), starts(good, '잠이')]),
    together ??
      say([starts(notes, '컨디션은'), starts(good, '컨디션이') ?? starts(notes, '컨디션이')]),
    say([...good, ...notes].filter((text) => /^(스트레칭|명상)/.test(text))),
    say([[...good, ...notes].find((text) => /걸음|걸었/.test(text))]),
    say([starts(notes, '식사'), starts(good, '카페인')]),
  ].filter(Boolean);
  // With few records the missing ones are asked for at the end, all at once.
  const concern = watch.find((item) => !item.told && !(few && item.kind.endsWith('missing')));
  return [
    facts.summary,
    ...plain,
    ...links.map((link) => say([link.text, link.reason])),
    ...(few ? [] : [say([concern?.text, facts.suggestion])]),
    ...(few ? [concern?.text, few].filter((text) => text !== undefined) : []),
  ];
}

/** The lines shown when the AI is unavailable: the story as it is. */
export const templateLines = (facts: Facts) => facts.sparse ?? storyOf(facts);
