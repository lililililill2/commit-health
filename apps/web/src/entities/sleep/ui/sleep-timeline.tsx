import { formatSleepDuration, sleepDuration, sleepSpan } from '../model/sleep-time';

const TICKS = ['18시', '24시', '6시', '12시'];

/** One night from 18:00 to 12:00 with the slept part filled; empty until both times are set. */
export function SleepTimeline({ bedtime, wakeTime }: { bedtime: string; wakeTime: string }) {
  const span = sleepSpan(bedtime, wakeTime);
  const duration = sleepDuration(bedtime, wakeTime);
  return (
    <figure className="space-y-2">
      <div className="relative h-9 overflow-hidden rounded-xl bg-[#1f3a52]/10">
        {TICKS.slice(1, -1).map((tick, index) => (
          <span
            key={tick}
            aria-hidden="true"
            style={{ left: `${((index + 1) / 3) * 100}%` }}
            className="absolute inset-y-2 w-px bg-[#1f3a52]/15"
          />
        ))}
        {span && (
          <span
            style={{ left: `${span.start * 100}%`, width: `${(span.end - span.start) * 100}%` }}
            className="absolute inset-y-1.5 rounded-lg bg-gradient-to-r from-[#4b5fa8] to-[#397ea9] shadow-sm motion-safe:transition-all motion-safe:duration-500"
          />
        )}
      </div>
      <div aria-hidden="true" className="flex justify-between text-[11px] text-[#55656f]">
        {TICKS.map((tick) => (
          <span key={tick}>{tick}</span>
        ))}
      </div>
      <figcaption className="sr-only">
        {span && duration !== null
          ? `${bedtime}에 잠들어 ${wakeTime}에 일어나 ${formatSleepDuration(duration)} 잤어요.`
          : '잠든 시간과 일어난 시간을 고르면 밤 시간표에 표시돼요.'}
      </figcaption>
    </figure>
  );
}
