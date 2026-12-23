import type { ReactNode } from 'react';

import type { DailyValue } from '@/entities/record-overview';
import { cn } from '@/shared/lib';

import { ChartFrame, type Tick } from './chart-frame';

interface Point {
  date: string;
  value: number;
  x: number;
  y: number;
}

const monthDay = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`;

/** A smooth curve through the points (Catmull-Rom as cubic Béziers) in a 0–100 box. */
function curve(points: Point[]) {
  if (!points.length) return '';
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    path += ` C ${c1x} ${Math.min(100, Math.max(0, c1y))} ${c2x} ${Math.min(100, Math.max(0, c2y))} ${p2.x} ${p2.y}`;
  }
  return path;
}

/** Condition scores (0–100) as a line with a soft area under it. */
export function LineChart({
  dates,
  today,
  days,
  ticks,
  format,
  overlay,
}: {
  dates: string[];
  today: string;
  days: DailyValue[];
  ticks: Tick[];
  format: (value: number) => string;
  overlay?: ReactNode;
}) {
  const index = new Map(dates.map((date, i) => [date, i]));
  const points: Point[] = days
    .filter((day) => index.has(day.date))
    .map((day) => ({
      date: day.date,
      value: day.value,
      x: ((index.get(day.date)! + 0.5) / dates.length) * 100,
      y: 100 - day.value,
    }));
  const line = curve(points);
  const last = points.at(-1);

  return (
    <ChartFrame ticks={ticks} dates={dates} today={today} overlay={overlay}>
      {points.length > 0 && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full animate-line-draw overflow-visible motion-reduce:animate-none"
        >
          <defs>
            <linearGradient id="condition-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#6cc3d6" stopOpacity="0.35" />
              <stop offset="1" stopColor="#6cc3d6" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d={`${line} L ${last!.x} 100 L ${points[0].x} 100 Z`}
            fill="url(#condition-area)"
            className="animate-fade-in [animation-delay:500ms] motion-reduce:animate-none"
          />
          <path
            d={line}
            fill="none"
            stroke="#397ea9"
            strokeWidth="3"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      <ul className="absolute inset-0">
        {points.map((point, i) => {
          const isLast = point === last;
          return (
            <li
              key={point.date}
              className="group absolute -translate-x-1/2 translate-y-1/2 hover:z-20"
              style={{ left: `${point.x}%`, bottom: `${point.value}%` }}
            >
              <span
                className={cn(
                  'block size-3 animate-cell-pop rounded-full border-2 border-[#397ea9] transition-transform duration-150 group-hover:scale-150 motion-reduce:animate-none',
                  isLast ? 'bg-[#397ea9]' : 'bg-white',
                )}
                style={{ animationDelay: `${300 + i * 30}ms` }}
              >
                <span className="sr-only">
                  {monthDay(point.date)} {format(point.value)}
                </span>
              </span>
              {isLast && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-[calc(100%+6px)] left-1/2 -translate-x-1/2 animate-fade-in rounded-full bg-[#397ea9] px-2 py-0.5 text-xs font-bold whitespace-nowrap text-white [animation-delay:900ms] group-hover:opacity-0"
                >
                  {format(point.value)}
                </span>
              )}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-[calc(100%+8px)] left-1/2 z-10 -translate-x-1/2 translate-y-1 rounded-lg bg-[#1b2a31] px-2.5 py-1.5 text-center text-xs whitespace-nowrap text-white opacity-0 shadow-lg transition duration-150 group-hover:translate-y-0 group-hover:opacity-100"
              >
                <span className="block text-[11px] text-white/70">{monthDay(point.date)}</span>
                <span className="font-bold">{format(point.value)}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </ChartFrame>
  );
}
