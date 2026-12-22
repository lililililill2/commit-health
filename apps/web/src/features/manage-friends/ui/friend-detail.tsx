'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';

import { useFriendRoom, type Friend } from '@/entities/friend';
import { AvatarPortrait, type Avatar } from '@/entities/profile';
import { buildHeatmap } from '@/entities/record-overview';
import { cn } from '@/shared/lib';

import { friendErrorMessage } from '../model/error-message';
import { GRASS_COLORS, grassLevel } from '../model/grass';
import { useFriendActions } from '../model/use-friend-actions';

/** Right panel for the picked friend: character, today's count, 12 weeks of grass, the room. */
export function FriendDetail({
  userId,
  friend,
  onClose,
}: {
  userId: string;
  friend: Friend;
  onClose: () => void;
}) {
  const room = useFriendRoom(userId, friend.id);
  const { remove } = useFriendActions();
  const [menuOpen, setMenuOpen] = useState(false);
  const weeks = room.data
    ? buildHeatmap(room.data.heatmap.from, room.data.heatmap.today, room.data.heatmap.days)
    : [];

  function unfriend() {
    setMenuOpen(false);
    if (remove.isPending) return;
    if (!window.confirm(`${friend.nickname}님과 친구를 끊을까요?`)) return;
    remove.mutate({ userId, id: friend.id }, { onSuccess: onClose });
  }

  return (
    <section aria-labelledby="friend-detail-heading" className="flex flex-col items-center">
      <div className="relative flex w-full items-center justify-between">
        <p className="text-[13px] font-medium text-[#6b7c85]">친구 정보</p>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-label="더보기"
            className="flex size-8 cursor-pointer items-center justify-center rounded-full bg-[#f5f9fa] hover:bg-[#e8f0f3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]"
          >
            <Image src="/friends/more.svg" alt="" width={16} height={5} />
          </button>
        </div>
        {menuOpen && (
          <div className="absolute top-10 right-0 z-10 w-36 overflow-hidden rounded-xl bg-white py-1 shadow-[0_8px_24px_rgb(31_51_71/0.16)]">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onClose();
              }}
              className="block w-full cursor-pointer px-4 py-2.5 text-left text-sm hover:bg-[#f5f9fa]"
            >
              요청 목록 보기
            </button>
            <button
              type="button"
              onClick={unfriend}
              className="block w-full cursor-pointer px-4 py-2.5 text-left text-sm text-[#c4473a] hover:bg-[#fdf0ee]"
            >
              친구 끊기
            </button>
          </div>
        )}
      </div>

      <div className="mt-1 size-22 overflow-hidden rounded-full bg-[#d4e8ed]">
        {room.data && <AvatarPortrait avatar={room.data.avatar as Avatar} className="size-full" />}
      </div>
      <h2 id="friend-detail-heading" className="mt-2.5 text-xl leading-[1.4] font-bold">
        {friend.nickname}
      </h2>
      <p className="text-[13px] leading-[1.4] font-medium text-[#55656f]">
        오늘 {friend.doneToday} / {friend.dailyRecordTarget} 기록
      </p>

      <div className="mt-4 flex w-full flex-col gap-2.5">
        <div className="flex items-center justify-between leading-[1.4]">
          <h3 className="text-sm font-bold">커밋 기록</h3>
          <p className="text-xs text-[#6b7c85]">최근 12주</p>
        </div>
        {room.isError ? (
          <p role="alert" className="py-8 text-center text-sm text-[#9a3324]">
            {friendErrorMessage(room.error, '잔디를 불러오지 못했어요.')}{' '}
            <button type="button" onClick={() => void room.refetch()} className="underline">
              다시 시도
            </button>
          </p>
        ) : (
          <div
            role="img"
            aria-label={`${friend.nickname}님의 최근 12주 기록`}
            className="grid w-full grid-flow-col grid-cols-12 grid-rows-7 gap-1"
          >
            {(weeks.length ? weeks : Array.from({ length: 12 }, () => null)).flatMap((week, w) =>
              Array.from({ length: 7 }, (_, d) => {
                const cell = week?.days[d];
                const isToday = cell && cell.date === room.data?.heatmap.today;
                return (
                  <span
                    key={`${w}-${d}`}
                    title={cell && !cell.future ? `${cell.date} · ${cell.count}개` : undefined}
                    className={cn(
                      'aspect-square min-w-0 rounded-[5px]',
                      !room.data && 'animate-pulse',
                      isToday && 'border-[1.5px] border-[#2f6f98]',
                    )}
                    style={{
                      backgroundColor:
                        GRASS_COLORS[cell && !cell.future ? grassLevel(cell.count) : 0],
                    }}
                  />
                );
              }),
            )}
          </div>
        )}
        <div className="flex items-center justify-end gap-1 text-[11px] text-[#6b7c85]">
          적음
          {GRASS_COLORS.map((color) => (
            <span
              key={color}
              className="size-2.5 rounded-[2px]"
              style={{ backgroundColor: color }}
            />
          ))}
          많음
        </div>
      </div>

      <GiftForm key={friend.id} userId={userId} friend={friend} />

      <Link
        href={`/friends/${friend.id}`}
        className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[#397ea9] text-[15px] font-bold text-white transition-colors hover:bg-[#2f6f98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
      >
        <Image
          src="/friends/home.svg"
          alt=""
          width={16}
          height={14}
          className="brightness-0 invert"
        />
        친구 방 구경하기
      </Link>
      {remove.isError && (
        <p role="alert" className="mt-3 text-sm text-[#9a3324]">
          {friendErrorMessage(remove.error, '친구를 끊지 못했어요. 다시 시도해 주세요.')}
        </p>
      )}
    </section>
  );
}

/** One line to a friend once a day; the friend gets coins from the system with it. */
function GiftForm({ userId, friend }: { userId: string; friend: Friend }) {
  const { gift } = useFriendActions();
  // A ready line so one tap sends it; anyone who wants to can write their own.
  const [message, setMessage] = useState('오늘도 화이팅!');
  const sent = friend.giftedToday || gift.isSuccess;
  return (
    <form
      className="mt-5 w-full space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        const text = message.trim();
        if (!text || sent || gift.isPending) return;
        gift.mutate({ userId, id: friend.id, message: text });
      }}
    >
      <div className="flex items-baseline justify-between leading-[1.4]">
        <label htmlFor="gift-message" className="text-sm font-bold">
          한마디 보내기
        </label>
        <p className="text-xs text-[#6b7c85]">친구가 10코인을 받아요 · 하루 한 번</p>
      </div>
      <div className="flex gap-2">
        <input
          id="gift-message"
          value={message}
          maxLength={40}
          disabled={sent}
          placeholder={sent ? '오늘은 보냈어요' : '한마디를 적어 주세요'}
          onChange={(event) => setMessage(event.target.value)}
          className="h-11 min-w-0 flex-1 rounded-xl border border-[#d9e3e6] bg-white px-3 text-sm placeholder:text-[#8a9aa2] focus-visible:border-[#397ea9] focus-visible:outline-2 focus-visible:outline-[#397ea9] disabled:bg-[#f5f9fa]"
        />
        <button
          type="submit"
          disabled={sent || gift.isPending || !message.trim()}
          className="h-11 shrink-0 cursor-pointer rounded-xl bg-[#e3f0f7] px-4 text-sm font-bold text-[#2f6c92] transition-colors hover:bg-[#d4e8ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {gift.isPending ? '보내는 중…' : sent ? '보냄' : '보내기'}
        </button>
      </div>
      {gift.isSuccess && (
        <p role="status" className="text-xs text-[#2f6c92]">
          {friend.nickname}님에게 보냈어요.
        </p>
      )}
      {gift.isError && (
        <p role="alert" className="text-xs text-[#9a3324]">
          {friendErrorMessage(gift.error, '보내지 못했어요. 잠시 뒤 다시 시도해 주세요.')}
        </p>
      )}
    </form>
  );
}
