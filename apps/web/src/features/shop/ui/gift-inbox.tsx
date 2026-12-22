'use client';

import { cn } from '@/shared/lib';

import { useClaimGift, useGifts } from '../model/gifts';

/** The oldest unopened friend reminder as a small card; nothing when there is none. */
export function GiftInbox({ className }: { className?: string }) {
  const gifts = useGifts();
  const claim = useClaimGift();
  const [gift, ...rest] = gifts.data?.inbox ?? [];
  if (!gift) return null;
  return (
    <section
      key={gift.id}
      aria-label="친구가 보낸 한마디"
      className={cn(
        'w-64 rounded-2xl bg-white p-3.5 shadow-[0_8px_16px_rgb(31_51_71/0.12)] transition duration-300 ease-out motion-reduce:transition-none starting:-translate-y-1 starting:opacity-0',
        className,
      )}
    >
      <p className="text-[13px] text-[#55656f]">
        <span className="font-bold text-[#1f2e3b]">{gift.from}</span>님이 {gift.coins}코인과 함께
        {rest.length > 0 && <span> · {rest.length}개 더</span>}
      </p>
      <p className="mt-1 text-[15px] font-medium break-words text-[#1f2e3b]">“{gift.message}”</p>
      <button
        type="button"
        disabled={claim.isPending}
        onClick={() => claim.mutate(gift.id)}
        className="mt-2.5 flex h-9 w-full cursor-pointer items-center justify-center rounded-xl bg-[#397ea9] text-sm font-bold text-white transition-colors hover:bg-[#2f6f98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9] disabled:cursor-not-allowed disabled:opacity-60"
      >
        {claim.isPending ? '받는 중…' : `${gift.coins}코인 받기`}
      </button>
      {claim.isError && (
        <p role="alert" className="mt-1.5 text-xs text-[#9a3324]">
          받지 못했어요. 다시 눌러 주세요.
        </p>
      )}
    </section>
  );
}
