import { cn } from '@/shared/lib';

import { buildMonth, type DayCount, type HeatLevel } from '../model/heatmap';

const LEVEL_CLASS: Record<HeatLevel, string> = {
  0: 'bg-[#edf2f4] text-[#55656f]',
  1: 'bg-[#bfe6ee] text-[#1f2e3b]',
  2: 'bg-[#6fb9d6] text-[#1f2e3b]',
  3: 'bg-[#397ea9] text-white',
};
const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];

const dayLabel = (date: string, count: number) =>
  `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일 · ${count ? `기록 ${count}개` : '기록 없음'}`;

/** This month's daily record counts as a Monday-first calendar; darker means more records. */
export function RecordHeatmap({ today, days }: { today: string; days: DayCount[] }) {
  const { offset, cells } = buildMonth(today, days);
  return (
    <figure className="space-y-4">
      <div>
        <div aria-hidden="true" className="grid grid-cols-7 gap-1.5 pb-2 sm:gap-2">
          {WEEKDAYS.map((label) => (
            <span key={label} className="text-center text-xs text-[#55656f]">
              {label}
            </span>
          ))}
        </div>
        <ol className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {cells.map((cell, index) => (
            <li
              key={cell.date}
              title={cell.future ? undefined : dayLabel(cell.date, cell.count)}
              style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
              className={cn(
                'grid h-10 place-items-center rounded-lg text-[13px] font-bold sm:h-11 sm:rounded-xl',
                cell.future ? 'bg-[#f7fafa] text-[#b5c3c8]' : LEVEL_CLASS[cell.level],
                cell.date === today && 'outline-2 outline-offset-1 outline-[#397ea9]',
              )}
            >
              <span aria-hidden="true">{index + 1}</span>
              {!cell.future && <span className="sr-only">{dayLabel(cell.date, cell.count)}</span>}
            </li>
          ))}
        </ol>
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
