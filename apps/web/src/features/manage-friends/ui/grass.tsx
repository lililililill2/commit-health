import type { FriendRoom } from '@/entities/friend';
import { buildHeatmap } from '@/entities/record-overview';
import { cn } from '@/shared/lib';

import { GRASS_COLORS, grassLevel } from '../model/grass';

/** Twelve weeks of how many records someone made each day; pulses until the room arrives. */
export function Grass({ nickname, room }: { nickname: string; room?: FriendRoom }) {
  const weeks = room ? buildHeatmap(room.heatmap.from, room.heatmap.today, room.heatmap.days) : [];
  return (
    <div
      role="img"
      aria-label={`${nickname}님의 최근 12주 기록`}
      className="grid w-full grid-flow-col grid-cols-12 grid-rows-7 gap-1"
    >
      {(weeks.length ? weeks : Array.from({ length: 12 }, () => null)).flatMap((week, w) =>
        Array.from({ length: 7 }, (_, d) => {
          const cell = week?.days[d];
          const isToday = cell && cell.date === room?.heatmap.today;
          return (
            <span
              key={`${w}-${d}`}
              title={cell && !cell.future ? `${cell.date} · ${cell.count}개` : undefined}
              className={cn(
                'aspect-square min-w-0 rounded-[5px]',
                !room && 'animate-pulse',
                isToday && 'border-[1.5px] border-[#2f6f98]',
              )}
              style={{
                backgroundColor: GRASS_COLORS[cell && !cell.future ? grassLevel(cell.count) : 0],
              }}
            />
          );
        }),
      )}
    </div>
  );
}
