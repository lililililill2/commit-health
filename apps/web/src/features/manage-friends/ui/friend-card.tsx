import Image from 'next/image';

import type { Friend } from '@/entities/friend';
import { goalPercent } from '@/entities/friend';
import { cn } from '@/shared/lib';

import { RECORD_ICONS } from '../model/record-icons';
import { Face } from './face';

export function FriendCard({
  friend,
  selected,
  onSelect,
  className,
}: {
  friend: Friend;
  selected: boolean;
  onSelect: () => void;
  className?: string;
}) {
  const reached = friend.doneToday >= friend.dailyRecordTarget;
  const status =
    friend.doneToday === 0
      ? '아직 기록 전이에요'
      : reached
        ? '오늘 목표 달성'
        : `오늘 ${friend.doneToday} / ${friend.dailyRecordTarget} 기록`;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${friend.nickname}, ${status}`}
      className={cn(
        'flex w-full cursor-pointer items-center gap-4 rounded-[20px] border-[1.5px] bg-white px-5 py-4 text-left shadow-[0_8px_12px_rgb(31_51_71/0.08)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]',
        selected ? 'border-[#397ea9]' : 'border-transparent hover:border-[#9fd3df]',
        className,
      )}
    >
      <Face
        nickname={friend.nickname}
        avatar={friend.avatar}
        className="size-12 shrink-0 text-lg"
      />
      <span className="flex w-32 min-w-0 shrink-0 flex-col gap-0.5 leading-[1.4] sm:w-36">
        <span className="truncate text-base font-bold text-[#1f2d3a]">{friend.nickname}</span>
        <span className={cn('truncate text-xs', reached ? 'text-[#2f7d52]' : 'text-[#6b7c85]')}>
          {status}
        </span>
      </span>
      <span className="hidden shrink-0 gap-1 md:flex" aria-hidden="true">
        {RECORD_ICONS.map(({ key, title, icon }) => (
          <span
            key={key}
            title={`${title} ${friend.done[key] ? '했어요' : '아직'}`}
            className={cn(
              'flex size-6 items-center justify-center rounded-lg',
              friend.done[key] ? 'bg-[#d4e8ed]' : 'bg-[#f5f9fa]',
            )}
          >
            <Image
              src={icon}
              alt=""
              width={14}
              height={14}
              className={friend.done[key] ? undefined : 'opacity-35 grayscale'}
            />
          </span>
        ))}
      </span>
      <span className="flex min-w-16 flex-1 items-center gap-3">
        <span className="block h-1.5 flex-1 overflow-hidden rounded-[3px] bg-[#eef3f5]">
          <span
            className={cn('block h-full rounded-[3px]', reached ? 'bg-[#3fa76a]' : 'bg-[#397ea9]')}
            style={{ width: `${goalPercent(friend.doneToday, friend.dailyRecordTarget)}%` }}
          />
        </span>
        <span className="shrink-0 text-[13px] font-bold text-[#55656f] tabular-nums">
          {friend.doneToday} / {friend.dailyRecordTarget}
        </span>
      </span>
    </button>
  );
}
