'use client';

import { recentDays, useDailyRecord, type DailyRecordKind } from '@/entities/record-overview';
import { cn } from '@/shared/lib';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const weekday = (date: string) => WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
const dayLabel = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8, 10))}일`;

/** Seven small bars for the last week, with an optional goal line, under each record panel. */
export function RecentWeek({
  userId,
  kind,
  format,
  goal,
  max,
}: {
  userId: string;
  kind: DailyRecordKind;
  format: (value: number) => string;
  /** Draws a dashed line; bars at or above it turn green. */
  goal?: number;
  /** Fixed top of the scale, such as 100 for condition; otherwise the highest value or goal. */
  max?: number;
}) {
  const record = useDailyRecord(userId, kind);
  if (!record.data) return null;
  const days = recentDays(record.data);
  const recorded = days.flatMap((day) => (day.value === null ? [] : [day.value]));
  const top = max ?? Math.max(goal ?? 0, ...recorded, 1);
  const average = recorded.length
    ? recorded.reduce((total, value) => total + value, 0) / recorded.length
    : null;

  return (
    <section aria-labelledby={`recent-${kind}`} className="panel-card p-4">
      <div className="flex items-baseline justify-between">
        <h3 id={`recent-${kind}`} className="text-[13px] font-bold text-[#1f2d3a]">
          최근 7일
        </h3>
        <p className="text-[12px] text-[#55656f]">
          {average === null ? '아직 기록이 없어요' : `평균 ${format(average)}`}
        </p>
      </div>
      <div className="relative mt-3 h-20">
        {goal !== undefined && (
          <span
            aria-hidden="true"
            style={{ bottom: `${Math.min(1, goal / top) * 100}%` }}
            className="absolute inset-x-0 border-t border-dashed border-[#2f7d57]/60"
          />
        )}
        <ol className="flex h-full items-end gap-2">
          {days.map((day, index) => {
            const today = index === days.length - 1;
            const met = goal !== undefined && day.value !== null && day.value >= goal;
            return (
              <li key={day.date} className="flex h-full flex-1 flex-col justify-end">
                <span className="sr-only">
                  {dayLabel(day.date)} {day.value === null ? '기록 없음' : format(day.value)}
                </span>
                <span
                  aria-hidden="true"
                  style={{
                    height: day.value === null ? '4px' : `${Math.max(6, (day.value / top) * 100)}%`,
                  }}
                  className={cn(
                    'rounded-md motion-safe:transition-[height] motion-safe:duration-500',
                    day.value === null
                      ? 'bg-[#1f3a52]/10'
                      : met
                        ? 'bg-[#2f9d6a]'
                        : today
                          ? 'bg-[#397ea9]'
                          : 'bg-[#397ea9]/45',
                  )}
                />
              </li>
            );
          })}
        </ol>
      </div>
      <div aria-hidden="true" className="mt-1.5 flex gap-2 text-center text-[11px] text-[#55656f]">
        {days.map((day, index) => (
          <span
            key={day.date}
            className={cn('flex-1', index === days.length - 1 && 'font-bold text-[#397ea9]')}
          >
            {index === days.length - 1 ? '오늘' : weekday(day.date)}
          </span>
        ))}
      </div>
    </section>
  );
}
