import type { ReactNode } from 'react';

import type { DailyValue } from '@/entities/record-overview';
import { cn } from '@/shared/lib';

import { ChartFrame, GoalLine, type Tick } from './chart-frame';

export type BarTone = 'strong' | 'soft' | 'over';

const TONE_CLASS: Record<BarTone, string> = {
  strong: 'bg-[linear-gradient(180deg,#6cc3d6,#3a7fab)]',
  soft: 'bg-[#c5e8ef]',
  over: 'bg-[linear-gradient(180deg,#f2a196,#d9604f)]',
};

const monthDay = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`;

/** One bar per day of this month; days without a record show a small dot. */
export function BarChart({
  dates,
  today,
  days,
  max,
  ticks,
  goal,
  peer,
  tone,
  format,
  overlay,
}: {
  dates: string[];
  today: string;
  days: DailyValue[];
  max: number;
  ticks: Tick[];
  goal?: { value: number; label: string; tone?: 'blue' | 'red' };
  /** Average of people in the same age group. */
  peer?: { value: number; label: string };
  tone: (value: number) => BarTone;
  format: (value: number) => string;
  overlay?: ReactNode;
}) {
  const byDate = new Map(days.map((day) => [day.date, day]));
  return (
    <ChartFrame ticks={ticks} dates={dates} today={today} overlay={overlay}>
      <ul className="absolute inset-0 flex">
        {dates.map((date, index) => {
          const day = byDate.get(date);
          const isToday = date === today;
          return (
            // Raised on hover so the next bars and the goal line do not cover its label.
            <li
              key={date}
              className="group relative flex flex-1 items-end justify-center hover:z-20"
            >
              {isToday && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-[8%] -top-2 -bottom-2 rounded-full bg-[#eef4f7]"
                />
              )}
              {day ? (
                <span
                  className={cn(
                    'relative w-[68%] max-w-7 min-h-3 origin-bottom animate-bar-grow rounded-full transition-[filter,transform] duration-200 group-hover:-translate-y-0.5 group-hover:brightness-110 motion-reduce:animate-none',
                    isToday ? 'border-2 border-[#397ea9] bg-white' : TONE_CLASS[tone(day.value)],
                  )}
                  style={{
                    height: `${Math.min(day.value / max, 1) * 100}%`,
                    animationDelay: `${index * 18}ms`,
                  }}
                >
                  <span className="sr-only">
                    {monthDay(date)} {format(day.value)}
                  </span>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-10 -translate-x-1/2 translate-y-1 rounded-lg bg-[#1b2a31] px-2.5 py-1.5 text-center text-xs whitespace-nowrap text-white opacity-0 shadow-lg transition duration-150 group-hover:translate-y-0 group-hover:opacity-100"
                  >
                    <span className="block text-[11px] text-white/70">{monthDay(date)}</span>
                    <span className="font-bold">{format(day.value)}</span>
                  </span>
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="relative mb-1 size-1.5 rounded-full bg-[#cfdadf]"
                />
              )}
            </li>
          );
        })}
      </ul>
      {goal && <GoalLine at={goal.value / max} label={goal.label} tone={goal.tone} />}
      {peer && <GoalLine at={peer.value / max} label={peer.label} tone="peer" />}
    </ChartFrame>
  );
}
