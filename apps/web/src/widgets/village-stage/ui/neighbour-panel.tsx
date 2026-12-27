'use client';

import { useQueryClient } from '@tanstack/react-query';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef } from 'react';

import {
  GoalBar,
  useVillagerRoom,
  villageKey,
  type Village,
  type Villager,
} from '@/entities/friend';
import { AvatarPortrait, type Avatar } from '@/entities/profile';
import { Grass, friendErrorMessage, useFriendActions } from '@/features/manage-friends';

const REQUEST_LABEL = {
  none: '친구 하자고 하기',
  received: '먼저 온 친구 요청 받기',
  sent: '친구 요청을 보냈어요',
  friend: '이제 친구예요!',
} as const;

/** What a neighbour's front door tells: their character, how steady they are, and two ways on. */
export function NeighbourPanel({
  userId,
  town,
  villager,
  onClose,
}: {
  userId: string;
  town: number;
  villager: Villager;
  onClose: () => void;
}) {
  const { nickname } = villager;
  const room = useVillagerRoom(userId, nickname);
  const queryClient = useQueryClient();
  const { request } = useFriendActions();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const asked = villager.request === 'sent' || villager.request === 'friend';
  function ask() {
    if (asked || request.isPending) return;
    request.mutate(
      { userId, nickname },
      {
        // Only this neighbour changes, so the village is not built again.
        onSuccess: ({ status }) =>
          queryClient.setQueryData<Village>(
            villageKey(userId, town),
            (village) =>
              village && {
                ...village,
                villagers: village.villagers.map((item) =>
                  item.nickname === nickname
                    ? { ...item, request: status === 'ACCEPTED' ? 'friend' : 'sent' }
                    : item,
                ),
              },
          ),
      },
    );
  }

  return (
    <section
      aria-labelledby="neighbour-heading"
      className="flex w-85 flex-col items-center rounded-3xl bg-white/96 p-6 shadow-[0_16px_40px_rgb(31_51_71/0.18)]"
    >
      <div className="flex w-full items-center justify-between">
        <p className="text-[13px] font-medium text-[#6b7c85]">오늘의 이웃</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-[#f5f9fa] hover:bg-[#e8f0f3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
        >
          <Image src="/room/close.svg" alt="" width={12} height={12} />
        </button>
      </div>
      <div className="mt-1 size-22 overflow-hidden rounded-full bg-[#d4e8ed]">
        <AvatarPortrait avatar={villager.avatar as Avatar} className="size-full" />
      </div>
      <h2
        id="neighbour-heading"
        ref={heading}
        tabIndex={-1}
        className="mt-2.5 text-xl leading-[1.4] font-bold outline-none"
      >
        {nickname}
      </h2>
      <GoalBar
        done={villager.doneToday}
        target={villager.dailyRecordTarget}
        className="mt-3 w-full"
      />

      <div className="mt-5 flex w-full flex-col gap-2.5">
        <div className="flex items-center justify-between leading-[1.4]">
          <h3 className="text-sm font-bold">커밋 기록</h3>
          <p className="text-xs text-[#6b7c85]">최근 12주</p>
        </div>
        {room.isError ? (
          <p role="alert" className="py-8 text-center text-sm text-[#9a3324]">
            {friendErrorMessage(room.error, '기록을 불러오지 못했어요.')}{' '}
            <button type="button" onClick={() => void room.refetch()} className="underline">
              다시 시도
            </button>
          </p>
        ) : (
          <Grass nickname={nickname} room={room.data} />
        )}
      </div>

      <Link
        href={`/village/${encodeURIComponent(nickname)}?town=${town}`}
        className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[#397ea9] text-[15px] font-bold text-white transition-colors hover:bg-[#2f6f98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
      >
        <Image
          src="/friends/home.svg"
          alt=""
          width={16}
          height={14}
          className="brightness-0 invert"
        />
        방에 놀러 가기
      </Link>
      <button
        type="button"
        onClick={ask}
        disabled={asked || request.isPending}
        className="mt-2.5 h-12 w-full cursor-pointer rounded-[14px] bg-[#eef6f8] text-[15px] font-bold text-[#2f6f98] transition-colors hover:bg-[#dfeef2] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:bg-[#e6f4ec] disabled:text-[#2f7d57]"
      >
        {request.isPending ? '보내는 중…' : REQUEST_LABEL[villager.request ?? 'none']}
      </button>
      {request.isError && (
        <p role="alert" className="mt-3 text-center text-sm text-[#9a3324]">
          {friendErrorMessage(request.error, '요청을 보내지 못했어요. 다시 시도해 주세요.')}
        </p>
      )}
    </section>
  );
}
