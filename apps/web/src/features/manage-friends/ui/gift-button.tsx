'use client';

import Image from 'next/image';

import type { Friend } from '@/entities/friend';
import { cn } from '@/shared/lib';

import { friendErrorMessage } from '../model/error-message';
import { readGiftMessage } from '../model/gift-message';
import { useFriendActions } from '../model/use-friend-actions';

/**
 * One tap sends the friend today's reminder with the saved line; the system gives them coins.
 * Once a day per friend, so it locks after sending.
 */
export function GiftButton({
  userId,
  friend,
  className,
}: {
  userId: string;
  friend: Friend;
  className?: string;
}) {
  const { gift } = useFriendActions();
  const sent = friend.giftedToday || gift.isSuccess;
  const error = gift.isError
    ? friendErrorMessage(gift.error, '보내지 못했어요. 잠시 뒤 다시 시도해 주세요.')
    : undefined;
  const label = sent
    ? `${friend.nickname}님에게 오늘은 이미 선물했어요`
    : `${friend.nickname}님에게 10코인 선물 보내기`;
  return (
    <span className={cn('relative shrink-0', className)}>
      <button
        type="button"
        disabled={sent || gift.isPending}
        onClick={() => gift.mutate({ userId, id: friend.id, message: readGiftMessage() })}
        aria-label={label}
        title={label}
        className={cn(
          'flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-2xl bg-white shadow-[0_8px_12px_rgb(31_51_71/0.08)] transition-colors hover:bg-[#e3f0f7] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:hover:bg-white',
          error && 'ring-2 ring-[#c4473a]',
        )}
      >
        <Image
          src="/friends/gift.svg"
          alt=""
          width={22}
          height={22}
          className={cn(
            'transition',
            sent && 'opacity-30 grayscale',
            gift.isPending && 'animate-pulse',
          )}
        />
      </button>
      {error && (
        <p
          role="alert"
          className="absolute top-full right-0 z-10 mt-1.5 w-48 rounded-lg bg-white px-2.5 py-1.5 text-xs text-[#9a3324] shadow-[0_8px_16px_rgb(31_51_71/0.12)]"
        >
          {error}
        </p>
      )}
    </span>
  );
}
