'use client';

import Image from 'next/image';

import type { ReceivedRequest, SentRequest } from '@/entities/friend';

import { friendErrorMessage } from '../model/error-message';
import { useFriendActions } from '../model/use-friend-actions';
import { Face } from './face';

const pill =
  'min-h-8 cursor-pointer rounded-full px-3 py-1.5 text-xs leading-[1.4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-50';

/** Right panel while no friend is picked: requests to answer, then ones still waiting. */
export function RequestsPanel({
  userId,
  received,
  sent,
  hasFriends,
}: {
  userId: string;
  received: ReceivedRequest[];
  sent: SentRequest[];
  hasFriends: boolean;
}) {
  const { accept, remove } = useFriendActions();
  const busy = accept.isPending || remove.isPending;
  const failed = accept.error ?? remove.error;
  const hasError = accept.isError || remove.isError;

  return (
    <section aria-labelledby="received-heading" className="flex h-full flex-col gap-4">
      <h2 id="received-heading" className="flex items-center gap-1.5 text-base font-bold">
        받은 친구 요청
        {received.length > 0 && <span className="text-[#c4473a]">{received.length}</span>}
      </h2>
      {received.length > 0 ? (
        <ul className="space-y-4">
          {received.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-3 rounded-[14px] bg-[#f5f9fa] px-3.5 py-3"
            >
              <Face nickname={item.nickname} avatar={item.avatar} className="size-10 text-sm" />
              <p className="min-w-0 flex-1 truncate text-sm font-bold">{item.nickname}</p>
              <button
                type="button"
                disabled={busy}
                onClick={() => accept.mutate({ userId, id: item.id })}
                className={`${pill} bg-[#397ea9] font-bold text-white`}
              >
                수락
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => remove.mutate({ userId, id: item.id })}
                className={`${pill} border border-[#dbe6ea] bg-white font-medium text-[#55656f]`}
              >
                거절
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-2 py-10">
          <span className="flex size-12 items-center justify-center rounded-full bg-[#f5f9fa]">
            <Image src="/friends/bell.svg" alt="" width={21} height={20} />
          </span>
          <p className="text-sm font-medium text-[#6b7c85]">받은 요청이 없어요</p>
        </div>
      )}

      {sent.length > 0 && (
        <>
          <div className="h-px bg-[#e8f0f3]" />
          <h3 className="text-[13px] font-medium text-[#6b7c85]">보낸 요청</h3>
          <ul className="space-y-2">
            {sent.map((item) => (
              <li key={item.id} className="flex items-center gap-3">
                <Face nickname={item.nickname} className="size-8 text-xs" />
                <p className="min-w-0 flex-1 truncate text-sm text-[#55656f]">
                  <span className="font-bold text-[#1f2d3a]">{item.nickname}</span> 수락 대기 중
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => remove.mutate({ userId, id: item.id })}
                  className={`${pill} border border-[#dbe6ea] bg-white font-medium text-[#55656f]`}
                >
                  취소
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {hasError && (
        <p role="alert" className="text-sm text-[#9a3324]">
          {friendErrorMessage(failed, '처리하지 못했어요. 다시 시도해 주세요.')}
        </p>
      )}

      {hasFriends && (
        <>
          <div className="h-px bg-[#e8f0f3]" />
          <div className="flex flex-1 flex-col items-center justify-center gap-2.5 py-6 text-center">
            <span className="flex size-14 items-center justify-center rounded-full bg-[#eef6f8]">
              <Image src="/friends/gift.svg" alt="" width={24} height={24} />
            </span>
            <p className="text-[15px] font-bold text-[#2c3e4a]">친구를 눌러 보세요</p>
            <p className="text-[13px] leading-[1.4] text-[#6b7c85]">
              친구의 잔디와 오늘 기록을 보고
              <br />
              방에 놀러 갈 수 있어요
            </p>
          </div>
        </>
      )}
    </section>
  );
}
