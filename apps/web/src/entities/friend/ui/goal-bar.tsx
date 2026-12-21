import { goalPercent } from '../model/progress';

/** "오늘 3 / 4" with a bar toward the friend's own daily goal. */
export function GoalBar({
  done,
  target,
  className,
}: {
  done: number;
  target: number;
  className?: string;
}) {
  const percent = goalPercent(done, target);
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-[#55656f]">오늘</span>
        <span className="font-bold text-[#1f2e3b] tabular-nums">
          {done} / {target}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="오늘 기록"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.min(done, target)}
        aria-valuetext={`${target}개 중 ${done}개 기록`}
        className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#e3ebed]"
      >
        <div
          className="h-full rounded-full bg-[#397ea9] transition-[width] duration-500"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
