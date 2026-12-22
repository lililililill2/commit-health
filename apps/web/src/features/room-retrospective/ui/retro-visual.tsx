'use client';

import type { ReactNode } from 'react';

import { cn } from '@/shared/lib';

import {
  formatMinutes,
  linkSides,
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

/** Seven bars, one a day, growing in one after another; a dashed line marks the goal. */
function WeekBars({
  days,
  value,
  max,
  goal,
  tone,
  marker,
}: {
  days: RetroChartDay[];
  value: (day: RetroChartDay) => number | null;
  max: number;
  goal?: { value: number; label: string };
  tone: (value: number) => string;
  marker?: (day: RetroChartDay) => boolean;
}) {
  const percent = (amount: number) => `${Math.min(100, (amount / max) * 100)}%`;
  return (
    <div className="mt-2">
      {goal && (
        // The goal's name sits above the chart so the bars never hide it.
        <p className="mb-1.5 flex items-center justify-end gap-1.5 text-[10px] font-bold text-[#2f6c92]">
          <span className="w-4 border-t border-dashed border-[#3a7fab]" />
          {goal.label}
        </p>
      )}
      <div className="relative h-24">
        <ul className="absolute inset-0 flex items-end gap-1.5">
          {days.map((day, index) => {
            const amount = value(day);
            return (
              <li key={day.date} className="relative flex h-full flex-1 items-end justify-center">
                {amount === null ? (
                  <span className="mb-0.5 size-1.5 rounded-full bg-[#cfdadf]" />
                ) : (
                  <span
                    className={cn(
                      'w-full max-w-6 origin-bottom rounded-t-md motion-safe:animate-bar-grow',
                      tone(amount),
                    )}
                    style={{
                      height: percent(Math.max(amount, max * 0.03)),
                      animationDelay: `${index * 60}ms`,
                    }}
                  />
                )}
                {marker?.(day) && (
                  <span className="absolute -bottom-0.5 size-1.5 translate-y-full rounded-full bg-[#d9604f]" />
                )}
              </li>
            );
          })}
        </ul>
        {goal && (
          <div
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#3a7fab]/70"
            style={{ bottom: percent(goal.value) }}
          />
        )}
      </div>
      <ul className="mt-2 flex gap-1.5">
        {days.map((day) => (
          <li key={day.date} className="flex-1 text-center text-[11px] text-[#7a8b94]">
            {weekday(day.date)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One day's value as a filled track against a goal and the usual. */
function DayTrack({
  value,
  max,
  over = false,
  goal,
  usual,
}: {
  value: number;
  max: number;
  over?: boolean;
  goal?: { value: number; label: string };
  usual?: { value: number; label: string } | null;
}) {
  const percent = (amount: number) => `${Math.min(100, (amount / max) * 100)}%`;
  return (
    <div className="mt-6 mb-5">
      <div className="relative h-3 rounded-full bg-[#eef4f7]">
        <span
          className={cn(
            'absolute inset-y-0 left-0 origin-left rounded-full motion-safe:animate-bar-grow-x',
            over ? OVER : STRONG,
          )}
          style={{ width: percent(value) }}
        />
        {/* The goal is named above the track and the usual below, so close marks never overlap. */}
        {(
          [
            [goal, 'bottom-full mb-1 font-bold text-[#2f6c92]'],
            [usual, 'top-full mt-1 font-medium text-[#55656f]'],
          ] as const
        ).map(
          ([mark, place]) =>
            mark && (
              <span
                key={mark.label}
                className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-[#1f2e3b]/60"
                style={{ left: percent(mark.value) }}
              >
                <span
                  className={cn(
                    'absolute left-1/2 -translate-x-1/2 text-[10px] whitespace-nowrap',
                    place,
                  )}
                >
                  {mark.label}
                </span>
              </span>
            ),
        )}
      </div>
    </div>
  );
}

/** Two horizontal bars side by side: the two kinds of days a discovery compares. */
function Compare({
  labels,
  yes,
  no,
  format,
}: {
  labels: readonly [string, string];
  yes: number;
  no: number;
  format: (value: number) => string;
}) {
  const max = Math.max(yes, no) * 1.1 || 1;
  return (
    <ul className="mt-3 flex flex-col gap-2.5">
      {(
        [
          [labels[0], yes, STRONG],
          [labels[1], no, SOFT],
        ] as const
      ).map(([label, value, tone], index) => (
        <li key={label}>
          <div className="flex justify-between text-xs text-[#55656f]">
            <span>{label}</span>
            <span className="font-bold text-[#1f2e3b]">{format(value)}</span>
          </div>
          <div className="mt-1 h-3 rounded-full bg-[#eef4f7]">
            <span
              className={cn(
                'block h-full origin-left rounded-full motion-safe:animate-bar-grow-x',
                tone,
              )}
              style={{ width: `${(value / max) * 100}%`, animationDelay: `${index * 120}ms` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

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

  const link = linkSides(kind, chart);
  if (link && link.yes !== null && link.no !== null) {
    const format = link.unit === 'minutes' ? formatMinutes : (value: number) => `${value}점`;
    const gap = Math.abs(link.yes - link.no);
    return {
      title: '발견',
      headline: `${link.unit === 'minutes' ? '잠' : '컨디션'} ${link.unit === 'minutes' ? formatMinutes(gap) : `${gap}점`} 차이`,
      body: <Compare labels={link.labels} yes={link.yes} no={link.no} format={format} />,
    };
  }
  // A discovery without both sides here falls back to its main record.
  const base: VisualKind =
    kind === 'link-caffeine' ? 'sleep' : kind.startsWith('link-') ? 'condition' : kind;

  if (base === 'sleep') {
    const value = average(days.map((item) => item.sleepMinutes));
    if (value === null) return null;
    const max = Math.max(goals.sleepMinutes, ...days.map((item) => item.sleepMinutes ?? 0)) * 1.12;
    const goal = { value: goals.sleepMinutes, label: `목표 ${formatMinutes(goals.sleepMinutes)}` };
    return {
      title: single ? '어젯밤 잠' : '수면',
      headline: single ? formatMinutes(value) : `평균 ${formatMinutes(value)}`,
      body: single ? (
        <DayTrack
          value={value}
          max={max}
          goal={goal}
          usual={usual.sleepMinutes === null ? null : { value: usual.sleepMinutes, label: '평소' }}
        />
      ) : (
        <WeekBars
          days={days}
          value={(item) => item.sleepMinutes}
          max={max}
          goal={goal}
          tone={(amount) => (amount >= goals.sleepMinutes ? STRONG : SOFT)}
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
      headline: `${single ? '' : '평균 '}${Math.round(value)}점`,
      body: single ? (
        <DayTrack
          value={value}
          max={100}
          usual={previous === null ? null : { value: previous, label: `평소 ${previous}점` }}
        />
      ) : (
        <WeekBars
          days={days}
          value={(item) => item.condition}
          max={100}
          goal={previous === null ? undefined : { value: previous, label: `지난주 ${previous}점` }}
          tone={() => STRONG}
        />
      ),
    };
  }
  if (base === 'caffeine') {
    const value = average(days.map((item) => item.caffeineMg));
    if (value === null) return null;
    const max = Math.max(goals.caffeineMg * 1.5, ...days.map((item) => item.caffeineMg ?? 0));
    const goal = { value: goals.caffeineMg, label: `기준 ${goals.caffeineMg}mg` };
    return {
      title: '카페인',
      headline: `${single ? '' : '평균 '}${Math.round(value)}mg`,
      body: single ? (
        <>
          <DayTrack value={value} max={max} over={value > goals.caffeineMg} goal={goal} />
          {day.lateCaffeine && <Chip done={false}>오후 3시 이후에도 마셨어요</Chip>}
        </>
      ) : (
        <>
          <WeekBars
            days={days}
            value={(item) => item.caffeineMg}
            max={max}
            goal={goal}
            tone={(amount) => (amount > goals.caffeineMg ? OVER : STRONG)}
            marker={(item) => item.lateCaffeine}
          />
          <p className="mt-3 flex items-center gap-1 text-[11px] text-[#7a8b94]">
            <span className="size-1.5 rounded-full bg-[#d9604f]" />
            오후 3시 이후에 마신 날
          </p>
        </>
      ),
    };
  }
  if (base === 'steps') {
    const value = average(days.map((item) => item.steps));
    if (value === null) return null;
    const max = Math.max(goals.steps, ...days.map((item) => item.steps ?? 0)) * 1.12;
    const goal = { value: goals.steps, label: `목표 ${number.format(goals.steps)}보` };
    return {
      title: '걸음',
      headline: `${single ? '' : '평균 '}${number.format(Math.round(value))}보`,
      body: single ? (
        <DayTrack value={value} max={max} goal={goal} />
      ) : (
        <WeekBars
          days={days}
          value={(item) => item.steps}
          max={max}
          goal={goal}
          tone={(amount) => (amount >= goals.steps ? STRONG : SOFT)}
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
        <WeekBars days={days} value={(item) => item.meals} max={3.3} tone={() => STRONG} />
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

/** The small chart card shown above the dialogue for the line being said. */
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
    <div
      // A new card pops in whenever the chart changes, not on every line.
      key={kind}
      className={cn(
        'rounded-[20px] border border-[#e3ebed] bg-white/96 px-4 pt-3.5 pb-3 shadow-[0_16px_40px_rgb(31_51_71/0.16)] backdrop-blur motion-safe:animate-cell-pop',
        className,
      )}
    >
      <p className="text-xs font-bold text-[#7a8b94]">{shown.title}</p>
      <p className="mt-0.5 text-lg font-bold text-[#1f2e3b]">{shown.headline}</p>
      {shown.body}
    </div>
  );
}
