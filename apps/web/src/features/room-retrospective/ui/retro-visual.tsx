'use client';

import type { ReactNode } from 'react';

import { cn } from '@/shared/lib';

import {
  formatMinutes,
  linkFor,
  type RetroChart,
  type RetroChartDay,
  type VisualKind,
} from '../model/retro-visual';

const STRONG = 'bg-[linear-gradient(180deg,#6cc3d6,#3a7fab)]';
const SOFT = 'bg-[#c5e8ef]';
const OVER = 'bg-[linear-gradient(180deg,#f2a196,#d9604f)]';
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const weekday = (date: string) => WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
const number = new Intl.NumberFormat('ko-KR');

const average = (values: (number | null)[]) => {
  const known = values.filter((value): value is number => value !== null);
  return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
};

interface Bar {
  key: string;
  label: string;
  /** null shows a small dot: nothing was recorded. */
  value: number | null;
  tone: string;
  /** The value written under the label, when there are few enough bars to fit it. */
  caption?: string;
}

/** Upright rounded bars with grid lines and a dashed goal, like the graphs on My page. */
function Bars({
  bars,
  max,
  tick,
  format,
  goal,
}: {
  bars: Bar[];
  max: number;
  /** Text for the grid lines at 0, half and the top. */
  tick: (value: number) => string;
  format: (value: number) => string;
  goal?: { value: number; label: string; over?: boolean };
}) {
  const percent = (amount: number) => `${Math.min(100, (amount / max) * 100)}%`;
  const lines = [0, max / 2, max];
  return (
    <div className={cn('grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-2.5', goal ? 'mt-10' : 'mt-5')}>
      <div aria-hidden="true" className="relative">
        {/* Invisible copies give the column the width of its widest label. */}
        {lines.map((value) => (
          <span key={value} className="invisible block h-0 text-[11px]">
            {tick(value)}
          </span>
        ))}
        {lines.map((value) => (
          <span
            key={value}
            className="absolute right-0 translate-y-1/2 text-[11px] whitespace-nowrap text-[#55656f]"
            style={{ bottom: percent(value) }}
          >
            {tick(value)}
          </span>
        ))}
      </div>
      <div className="relative h-28 sm:h-40">
        {lines.map((value) => (
          <span
            key={value}
            aria-hidden="true"
            className="absolute inset-x-0 h-px bg-[#e8eef0]"
            style={{ bottom: percent(value) }}
          />
        ))}
        <ul className="absolute inset-0 flex">
          {bars.map((bar, index) => (
            <li key={bar.key} className="relative flex flex-1 items-end justify-center">
              {bar.value === null ? (
                <span className="mb-1 size-1.5 rounded-full bg-[#cfdadf]" />
              ) : (
                <span
                  className={cn(
                    'min-h-3 w-[60%] max-w-9 origin-bottom rounded-full motion-safe:animate-bar-grow',
                    bar.tone,
                  )}
                  style={{ height: percent(bar.value), animationDelay: `${150 + index * 60}ms` }}
                />
              )}
              <span className="sr-only">
                {bar.label} {bar.value === null ? '기록 없음' : format(bar.value)}
              </span>
            </li>
          ))}
        </ul>
        {goal && (
          <>
            <div
              className={cn(
                'pointer-events-none absolute inset-x-0 border-t-2 border-dashed motion-safe:animate-fade-in motion-safe:[animation-delay:500ms]',
                goal.over ? 'border-[#e2675a]' : 'border-[#8fbfd6]',
              )}
              style={{ bottom: percent(goal.value) }}
            />
            {/* Named above the plot: on the line it would hide the narrow bars. */}
            <span
              className={cn(
                'absolute right-0 bottom-full mb-2 flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap',
                goal.over ? 'bg-[#fde7e3] text-[#c2493b]' : 'bg-[#e3f1f6] text-[#2f6c92]',
              )}
            >
              <span className="w-3.5 border-t-2 border-dashed border-current" />
              {goal.label}
            </span>
          </>
        )}
      </div>
      <span />
      <ul aria-hidden="true" className="flex">
        {bars.map((bar) => (
          <li
            key={bar.key}
            className="flex flex-1 flex-col items-center text-center text-xs break-keep text-[#55656f]"
          >
            {bar.label}
            {bar.caption && <span className="text-sm font-bold text-[#1f2e3b]">{bar.caption}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

const hours = (minutes: number) => `${Math.round((minutes / 60) * 10) / 10}h`;
const points = (value: number) => `${Math.round(value)}점`;
const roundUp = (value: number, step: number) => Math.ceil(value / step) * step;

function Chip({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-1 text-xs font-bold',
        done ? 'bg-[#e3f1f6] text-[#2f6c92]' : 'bg-[#f1f4f5] text-[#a3b1b7]',
      )}
    >
      {children}
    </span>
  );
}

/** What a kind of chart says: a title, the headline number and the chart itself. */
function content(kind: VisualKind, chart: RetroChart) {
  const { days, goals, usual } = chart;
  const single = days.length === 1;
  const [day] = days;
  const sum = (pick: (day: RetroChartDay) => number) =>
    days.reduce((total, item) => total + pick(item), 0);

  const weekBars = (
    value: (day: RetroChartDay) => number | null,
    tone: (amount: number) => string,
  ): Bar[] =>
    days.map((item) => {
      const amount = value(item);
      return {
        key: item.date,
        label: weekday(item.date),
        value: amount,
        tone: amount === null ? SOFT : tone(amount),
      };
    });
  /** Yesterday beside the user's usual, when there is one. */
  const dayBars = (
    value: number,
    tone: string,
    format: (value: number) => string,
    usually: number | null = null,
  ): Bar[] => [
    { key: 'day', label: '어제', value, tone, caption: format(value) },
    ...(usually === null
      ? []
      : [{ key: 'usual', label: '평소', value: usually, tone: SOFT, caption: format(usually) }]),
  ];

  const link = linkFor(kind, chart);
  if (link) {
    const minutes = link.unit === 'minutes';
    const format = minutes ? formatMinutes : points;
    return {
      title: '발견',
      headline: `${minutes ? '잠' : '컨디션'} ${format(Math.abs(link.yes - link.no))} 차이`,
      body: (
        <Bars
          bars={[
            {
              key: 'yes',
              label: link.labels[0],
              value: link.yes,
              tone: STRONG,
              caption: format(link.yes),
            },
            {
              key: 'no',
              label: link.labels[1],
              value: link.no,
              tone: SOFT,
              caption: format(link.no),
            },
          ]}
          max={minutes ? Math.max(600, roundUp(Math.max(link.yes, link.no), 120)) : 100}
          tick={minutes ? hours : points}
          format={format}
        />
      ),
    };
  }
  // A discovery without both sides here falls back to its main record.
  const base: VisualKind =
    kind === 'link-caffeine' ? 'sleep' : kind.startsWith('link-') ? 'condition' : kind;

  if (base === 'sleep') {
    const value = average(days.map((item) => item.sleepMinutes));
    if (value === null) return null;
    const top = Math.max(goals.sleepMinutes, ...days.map((item) => item.sleepMinutes ?? 0));
    const tone = (amount: number) => (amount >= goals.sleepMinutes ? STRONG : SOFT);
    return {
      title: single ? '어젯밤 잠' : '수면',
      headline: single ? formatMinutes(value) : `평균 ${formatMinutes(value)}`,
      body: (
        <Bars
          bars={
            single
              ? dayBars(value, STRONG, formatMinutes, usual.sleepMinutes)
              : weekBars((item) => item.sleepMinutes, tone)
          }
          max={Math.max(600, roundUp(Math.max(top, usual.sleepMinutes ?? 0), 120))}
          tick={hours}
          format={formatMinutes}
          goal={{ value: goals.sleepMinutes, label: `목표 ${formatMinutes(goals.sleepMinutes)}` }}
        />
      ),
    };
  }
  if (base === 'condition') {
    const value = average(days.map((item) => item.condition));
    if (value === null) return null;
    const previous = usual.condition;
    return {
      title: '컨디션',
      headline: `${single ? '' : '평균 '}${points(value)}`,
      body: (
        <Bars
          bars={
            single
              ? dayBars(value, STRONG, points, previous)
              : weekBars(
                  (item) => item.condition,
                  () => STRONG,
                )
          }
          max={100}
          tick={points}
          format={points}
          goal={
            single || previous === null
              ? undefined
              : { value: previous, label: `지난주 ${previous}점` }
          }
        />
      ),
    };
  }
  if (base === 'caffeine') {
    const value = average(days.map((item) => item.caffeineMg));
    if (value === null) return null;
    const top = Math.max(goals.caffeineMg * 1.5, ...days.map((item) => item.caffeineMg ?? 0));
    const tone = (amount: number) => (amount > goals.caffeineMg ? OVER : STRONG);
    const format = (amount: number) => `${Math.round(amount)}mg`;
    return {
      title: '카페인',
      headline: `${single ? '' : '평균 '}${format(value)}`,
      body: (
        <Bars
          bars={
            single ? dayBars(value, tone(value), format) : weekBars((item) => item.caffeineMg, tone)
          }
          max={roundUp(top, 100)}
          tick={format}
          format={format}
          goal={{ value: goals.caffeineMg, label: `기준 ${goals.caffeineMg}mg`, over: true }}
        />
      ),
    };
  }
  if (base === 'steps') {
    const value = average(days.map((item) => item.steps));
    if (value === null) return null;
    const top = Math.max(goals.steps, ...days.map((item) => item.steps ?? 0));
    const tone = (amount: number) => (amount >= goals.steps ? STRONG : SOFT);
    const format = (amount: number) => `${number.format(Math.round(amount))}보`;
    return {
      title: '걸음',
      headline: `${single ? '' : '평균 '}${format(value)}`,
      body: (
        <Bars
          bars={single ? dayBars(value, tone(value), format) : weekBars((item) => item.steps, tone)}
          max={roundUp(top * 1.1, 2000)}
          tick={(amount) => number.format(amount)}
          format={format}
          goal={{ value: goals.steps, label: `목표 ${number.format(goals.steps)}보` }}
        />
      ),
    };
  }
  if (base === 'activity') {
    const stretching = sum((item) => item.stretching);
    const meditation = sum((item) => item.meditation);
    return {
      title: '몸과 마음',
      headline: `스트레칭 ${stretching}번 · 명상 ${meditation}번`,
      body: single ? (
        <div className="mt-3 flex gap-2">
          <Chip done={stretching > 0}>스트레칭</Chip>
          <Chip done={meditation > 0}>명상</Chip>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          {(
            [
              ['스트레칭', 'stretching'],
              ['명상', 'meditation'],
            ] as const
          ).map(([label, key]) => (
            <div key={key} className="flex items-center gap-2">
              <span className="w-12 text-xs text-[#55656f]">{label}</span>
              <ul className="flex flex-1 gap-1.5">
                {days.map((item, index) => (
                  <li
                    key={item.date}
                    className={cn(
                      'h-5 flex-1 rounded-md motion-safe:animate-cell-pop',
                      item[key] > 0 ? STRONG : 'bg-[#eef4f7]',
                    )}
                    style={{ animationDelay: `${index * 50}ms` }}
                  />
                ))}
              </ul>
            </div>
          ))}
        </div>
      ),
    };
  }
  if (base === 'meals') {
    const value = average(days.map((item) => item.mealKcal ?? null));
    if (value !== null) {
      const top = Math.max(...days.map((item) => item.mealKcal ?? 0));
      const format = (amount: number) => `${number.format(Math.round(amount))}kcal`;
      return {
        title: '식사',
        headline: `${single ? '' : '하루 평균 '}${format(value)}`,
        body: (
          <Bars
            bars={
              single
                ? dayBars(value, STRONG, format)
                : weekBars(
                    (item) => item.mealKcal ?? null,
                    () => STRONG,
                  )
            }
            max={Math.max(2000, roundUp(top, 500))}
            tick={(amount) => number.format(amount)}
            format={format}
          />
        ),
      };
    }
    // No food with known calories: count the meals instead.
    const meals = sum((item) => item.meals);
    return {
      title: '식사 기록',
      headline: single
        ? `${meals}끼`
        : `하루 평균 ${Math.round((meals / days.length) * 10) / 10}끼`,
      body: single ? (
        <div className="mt-3 flex gap-2">
          {['아침', '점심', '저녁'].map((label, index) => (
            <Chip key={label} done={index < meals}>
              {label}
            </Chip>
          ))}
        </div>
      ) : (
        <Bars
          bars={weekBars(
            (item) => item.meals || null,
            () => STRONG,
          )}
          max={4}
          tick={(amount) => `${amount}끼`}
          format={(amount) => `${amount}끼`}
        />
      ),
    };
  }
  // Summary: which days (or which records yesterday) were kept.
  if (single)
    return {
      title: '어제 남긴 기록',
      headline: '어제 하루',
      body: (
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Chip done={day.sleepMinutes !== null}>수면</Chip>
          <Chip done={day.condition !== null}>컨디션</Chip>
          <Chip done={day.caffeineMg !== null}>카페인</Chip>
          <Chip done={day.meals > 0}>식사</Chip>
          <Chip done={day.stretching > 0}>스트레칭</Chip>
          <Chip done={day.meditation > 0}>명상</Chip>
          <Chip done={day.steps !== null}>걸음</Chip>
        </div>
      ),
    };
  const recorded = days.filter(
    (item) =>
      item.sleepMinutes !== null ||
      item.condition !== null ||
      item.caffeineMg !== null ||
      item.meals > 0 ||
      item.stretching > 0 ||
      item.meditation > 0 ||
      item.steps !== null,
  );
  return {
    title: '기록한 날',
    headline: `${days.length}일 중 ${recorded.length}일`,
    body: (
      <ul className="mt-3 flex gap-1.5">
        {days.map((item, index) => {
          const kept = recorded.includes(item);
          return (
            <li key={item.date} className="flex flex-1 flex-col items-center gap-1">
              <span
                className={cn(
                  'grid aspect-square w-full max-w-8 place-items-center rounded-full text-[11px] font-bold motion-safe:animate-cell-pop',
                  kept ? `${STRONG} text-white` : 'bg-[#eef4f7] text-[#a3b1b7]',
                )}
                style={{ animationDelay: `${index * 50}ms` }}
              >
                {kept ? '✓' : ''}
              </span>
              <span className="text-[11px] text-[#7a8b94]">{weekday(item.date)}</span>
            </li>
          );
        })}
      </ul>
    ),
  };
}

/**
 * The chart panel beside the dialogue. It slides in from the right once and stays; only its
 * chart changes with the line being said.
 */
export function RetroVisual({
  kind,
  chart,
  className,
}: {
  kind: VisualKind;
  chart: RetroChart;
  className?: string;
}) {
  const shown = content(kind, chart);
  if (!shown) return null;
  return (
    <aside
      aria-label="기록 그래프"
      className={cn(
        'rounded-[24px] border border-[#e3ebed] bg-white/96 p-4 shadow-[0_16px_40px_rgb(31_51_71/0.16)] backdrop-blur motion-safe:animate-side-slide sm:p-6',
        className,
      )}
    >
      <div key={kind} className="motion-safe:animate-fade-in">
        <p className="text-[13px] font-medium text-[#55656f]">{shown.title}</p>
        <p className="mt-0.5 text-lg font-bold text-[#1f2e3b] sm:text-2xl">{shown.headline}</p>
        {shown.body}
      </div>
    </aside>
  );
}
