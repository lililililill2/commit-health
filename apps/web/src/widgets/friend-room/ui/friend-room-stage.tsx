'use client';

import Link from 'next/link';
import { useMemo } from 'react';

import { GoalBar, type FriendRoom } from '@/entities/friend';
import type { Avatar } from '@/entities/profile';
import { roomDesignOf } from '@/entities/room-design';
import { ROOM_ITEMS, RoomViewer, type RoomItemKey } from '@/features/room-viewer';
import { cn } from '@/shared/lib';

const chipClass = 'bg-white shadow-[0_8px_12px_rgb(31_51_71/0.1)]';
const KEYS = Object.keys(ROOM_ITEMS) as RoomItemKey[];

/** A friend's room to look around: which records are done today, nothing more. */
export function FriendRoomStage({ room }: { room: FriendRoom }) {
  const statuses = Object.fromEntries(
    KEYS.map((key) => [key, room.done[key] ? 'done' : 'todo'] as const),
  );

  const design = useMemo(() => roomDesignOf(room.designs ?? []), [room.designs]);

  return (
    <main
      aria-labelledby="friend-room-heading"
      className="fixed inset-0 z-10 overflow-hidden bg-[radial-gradient(ellipse_720px_450px_at_50%_48%,rgb(255_255_255/0.55),transparent),linear-gradient(180deg,#f8fbfa,#dcebee)] text-[#1f2d3a]"
    >
      {design.sky && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: `url(${design.sky})` }}
        />
      )}
      <h1 id="friend-room-heading" className="sr-only">
        {room.nickname}님의 방
      </h1>
      <div className="absolute inset-0">
        <RoomViewer
          statuses={statuses}
          avatar={room.avatar as Avatar}
          design={design}
          label={`${room.nickname}님의 방. 드래그해서 둘러볼 수 있어요.`}
        />
      </div>

      <div className="pointer-events-none absolute top-5 left-5 flex flex-col items-start gap-3 sm:top-7 sm:left-8">
        <Link
          href="/friends"
          className="pointer-events-auto inline-flex min-h-11 items-center rounded-full bg-white/72 px-4 text-sm font-medium text-[#1f2e3b] shadow-[0_4px_12px_rgb(31_51_71/0.06)] transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
        >
          ← 친구 목록
        </Link>
        <div className={`${chipClass} w-56 rounded-2xl px-4 py-3`}>
          <p className="text-[15px] font-bold wrap-anywhere">{room.nickname}님의 방</p>
          <GoalBar done={room.doneToday} target={room.dailyRecordTarget} className="mt-2" />
        </div>
      </div>

      <p className="pointer-events-none absolute inset-x-0 bottom-8 px-6 text-center text-[13px] text-[#55656f] sm:bottom-12">
        <span className={cn(design.sky && 'inline-block rounded-full bg-white/85 px-4 py-1.5')}>
          드래그해서 방을 둘러보세요 · 체크 표시는 오늘 한 기록이에요
        </span>
      </p>
    </main>
  );
}
