import type { ReactNode } from 'react';

import { cn } from '@/shared/lib';

export interface Tick {
  /** 0–1 from the bottom of the plot. */
  at: number;
  label: string;
}

const dayNumber = (date: string) => Number(date.slice(8, 10));

/** X-axis label for a date: 1일, 5일, 10일… and 오늘, skipping ones that would crowd 오늘. */
export function axisLabel(date: string, today: string) {
  if (date === today) return '오늘';
  const day = dayNumber(date);
  if (dayNumber(today) - day < 3) return null;
  return day === 1 || day % 5 === 0 ? `${day}일` : null;
}

/** Y-axis labels, grid lines and the x-axis day labels shared by the bar and line charts. */
export function ChartFrame({
  ticks,
  dates,
  today,
  children,
  overlay,
}: {
  ticks: Tick[];
  dates: string[];
  today: string;
  children: ReactNode;
  overlay?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[2.75rem_1fr] sm:grid-cols-[3.5rem_1fr] grid-rows-[1fr_auto] gap-y-3">
      <div aria-hidden="true" className="relative">
        {ticks.map((tick) => (
          <span
            key={tick.label}
            className="absolute left-0 translate-y-1/2 text-xs whitespace-nowrap text-[#55656f]"
            style={{ bottom: `${tick.at * 100}%` }}
          >
            {tick.label}
          </span>
        ))}
      </div>
      <div className="relative h-60 sm:h-80">
        {ticks.map((tick) => (
          <span
            key={tick.label}
            aria-hidden="true"
            className="absolute inset-x-0 h-px bg-[#e8eef0]"
            style={{ bottom: `${tick.at * 100}%` }}
          />
        ))}
        {children}
        {overlay}
      </div>
      <span />
      <div aria-hidden="true" className="flex">
        {dates.map((date) => {
          const label = axisLabel(date, today);
          return (
            <span
              key={date}
              className={cn(
                'flex-1 text-center text-xs whitespace-nowrap',
                date === today ? 'font-bold text-[#397ea9]' : 'text-[#55656f]',
              )}
            >
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export type LineTone = 'blue' | 'red' | 'peer';

const LINE_COLOR: Record<LineTone, string> = { blue: '#8fbfd6', red: '#e2675a', peer: '#9aa9b0' };
const LINE_LABEL: Record<LineTone, string> = {
  blue: 'right-0 bg-[#e3f1f6] text-[#2f6c92]',
  red: 'right-0 bg-[#fde7e3] text-[#c2493b]',
  // The peer label sits on the left so it does not cover the goal label on the right.
  peer: 'left-0 bg-[#eef1f3] text-[#4a5f69]',
};

/** Dashed goal or limit line (dotted for the peer average) with a pill label. */
export function GoalLine({
  at,
  label,
  tone = 'blue',
}: {
  at: number;
  label: string;
  tone?: LineTone;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute inset-x-0 animate-fade-in border-t-2 [animation-delay:400ms]',
        tone === 'peer' ? 'border-dotted' : 'border-dashed',
      )}
      style={{ bottom: `${Math.min(at, 1) * 100}%`, borderColor: LINE_COLOR[tone] }}
    >
      <span
        className={cn(
          'absolute -translate-y-[calc(100%+6px)] rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap',
          LINE_LABEL[tone],
        )}
      >
        {label}
      </span>
    </div>
  );
}
