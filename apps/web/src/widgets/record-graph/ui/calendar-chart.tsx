import type { DailyValue } from '@/entities/record-overview';
import { cn } from '@/shared/lib';

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];

const daysInMonth = (today: string) =>
  new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate();

/** This month as a Monday-first calendar; done days are blue with a check. */
export function CalendarChart({
  today,
  days,
  detail,
}: {
  today: string;
  days: DailyValue[];
  /** Small text under the day number on done days, e.g. "10분". */
  detail?: (day: DailyValue) => string;
}) {
  const prefix = today.slice(0, 8);
  const byDate = new Map(days.map((day) => [day.date, day]));
  const offset = (new Date(`${prefix}01T00:00:00Z`).getUTCDay() + 6) % 7;
  const total = daysInMonth(today);

  return (
    <div>
      <div aria-hidden="true" className="grid grid-cols-7 gap-1.5 pb-3 sm:gap-2.5">
        {WEEKDAYS.map((label) => (
          <span key={label} className="text-center text-[13px] text-[#55656f]">
            {label}
          </span>
        ))}
      </div>
      <ol className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
        {Array.from({ length: offset }, (_, i) => (
          <li key={`blank-${i}`} aria-hidden="true" />
        ))}
        {Array.from({ length: total }, (_, i) => {
          const date = `${prefix}${String(i + 1).padStart(2, '0')}`;
          const day = byDate.get(date);
          const isToday = date === today;
          const future = date > today;
          return (
            <li
              key={date}
              className={cn(
                'relative flex h-[52px] animate-cell-pop flex-col items-center justify-center rounded-xl px-1 transition sm:items-start sm:rounded-[14px] sm:px-3 duration-200 motion-reduce:animate-none',
                day
                  ? 'bg-[linear-gradient(180deg,#6cc3d6,#3a7fab)] text-white shadow-[0_4px_12px_rgb(58_127_171/0.25)] hover:-translate-y-0.5 hover:shadow-[0_8px_18px_rgb(58_127_171/0.3)]'
                  : isToday
                    ? 'border-2 border-[#397ea9] bg-white text-[#2f6c92]'
                    : future
                      ? 'bg-[#f7fafa] text-[#b5c3c8]'
                      : 'bg-[#f2f6f7] text-[#2f4350] hover:bg-[#e8f0f2]',
              )}
              style={{ animationDelay: `${(offset + i) * 14}ms` }}
            >
              <span className="text-[13px] font-bold">{i + 1}</span>
              {day && detail && <span className="text-[11px] text-white/85">{detail(day)}</span>}
              {!day && isToday && (
                <span className="text-[11px] whitespace-nowrap">
                  오늘<span className="hidden sm:inline"> 아직</span>
                </span>
              )}
              {day && (
                <span
                  aria-label="완료"
                  className="absolute top-1 right-1 grid size-4 place-items-center rounded-full bg-white/30 sm:top-1/2 sm:right-3 sm:size-6 sm:-translate-y-1/2"
                >
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    className="size-2.5 fill-none stroke-white sm:size-3.5 stroke-[3] [stroke-linecap:round] [stroke-linejoin:round]"
                  >
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
