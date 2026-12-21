import type { Friend } from '@/entities/friend';
import { goalPercent } from '@/entities/friend';

/** "오늘 친구 9명 중 7명이 기록했어요" with a bar. */
export function FriendsSummary({ friends }: { friends: Friend[] }) {
  const recorded = friends.filter((friend) => friend.doneToday > 0).length;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[20px] bg-white px-6 py-5 shadow-[0_8px_24px_rgb(31_51_71/0.08)]">
      <p className="text-[15px] leading-[1.4] font-medium text-[#2c3e4a]">
        오늘 친구 {friends.length}명 중{' '}
        <strong className="font-bold text-[#397ea9]">{recorded}명</strong>이 기록했어요
      </p>
      <div className="flex items-center gap-3">
        <div className="h-2 w-40 overflow-hidden rounded-[4px] bg-[#eef3f5] sm:w-60">
          <div
            className="h-full rounded-[4px] bg-[#397ea9]"
            style={{ width: `${goalPercent(recorded, friends.length)}%` }}
          />
        </div>
        <p className="text-[13px] font-bold text-[#55656f] tabular-nums">
          {recorded} / {friends.length}
        </p>
      </div>
    </div>
  );
}
