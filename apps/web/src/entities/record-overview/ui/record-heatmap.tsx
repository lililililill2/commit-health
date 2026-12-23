'use client';

import { useEffect, useRef } from 'react';

import { cn } from '@/shared/lib';

import { buildHeatmap, type DayCount, type HeatLevel } from '../model/heatmap';

const LEVEL_CLASS: Record<HeatLevel, string> = {
  0: 'bg-[#edf2f4]',
  1: 'bg-[#bfe6ee]',
  2: 'bg-[#6fb9d6]',
  3: 'bg-[#397ea9]',
};
const WEEKDAYS = ['월', '', '수', '', '금', '', ''];

const dayLabel = (date: string, count: number) =>
  `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일 · ${count ? `기록 ${count}개` : '기록 없음'}`;

/** A year of daily record counts in Monday-first week columns, like a contribution graph. */
export function RecordHeatmap({
  from,
  today,
  days,
  recordedDays,
}: {
  from: string;
  today: string;
  days: DayCount[];
  recordedDays: number;
}) {
  const weeks = buildHeatmap(from, today, days);
  const scroller = useRef<HTMLDivElement>(null);
  // On narrow screens the year scrolls sideways; start at the latest weeks.
  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, [today]);
  return (
    <figure className="space-y-3">
      {/* The side padding leaves room for today's outline, which this scrolling box would cut off. */}
      <div
        ref={scroller}
        className="-mx-5 overflow-x-auto px-5 pt-1 pb-2 [scrollbar-width:thin] sm:-mx-2 sm:px-2"
      >
        <div
          role="img"
          aria-label={`최근 1년 동안 ${recordedDays}일 기록했어요.`}
          className="grid min-w-[640px] grid-cols-[auto_1fr] gap-x-3"
        >
          <span />
          <div
            aria-hidden="true"
            className="grid gap-[3px] text-xs text-[#55656f]"
            style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}
          >
            {weeks.map((week) => (
              <span key={week.days[0].date} className="h-5 overflow-visible whitespace-nowrap">
                {week.month}
              </span>
            ))}
          </div>
          <div
            aria-hidden="true"
            className="grid grid-rows-7 gap-[3px] text-xs leading-none text-[#55656f]"
          >
            {WEEKDAYS.map((label, index) => (
              <span key={index} className="flex items-center">
                {label}
              </span>
            ))}
          </div>
          <div
            className="grid grid-flow-col grid-rows-7 gap-[3px]"
            style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}
          >
            {weeks.flatMap((week) =>
              week.days.map((cell) => (
                <span
                  key={cell.date}
                  title={cell.future ? undefined : dayLabel(cell.date, cell.count)}
                  className={cn(
                    'aspect-square rounded-[3px] transition-transform duration-150 hover:scale-125',
                    cell.future ? 'invisible' : LEVEL_CLASS[cell.level],
                    cell.date === today && 'outline-2 outline-offset-1 outline-[#397ea9]',
                  )}
                />
              )),
            )}
          </div>
        </div>
      </div>
      <figcaption className="flex flex-wrap items-center gap-1.5 text-xs text-[#55656f]">
        적음
        {([0, 1, 2, 3] as const).map((level) => (
          <span key={level} className={cn('size-3 rounded-[3px]', LEVEL_CLASS[level])} />
        ))}
        많음
        <span className="ml-2 text-[#6d828b]">걸음 수를 뺀 6가지 기록 기준</span>
      </figcaption>
    </figure>
  );
}
