'use client';

import { cn } from '@/shared/lib';

import { useWallet } from '../model/wallet';

const full = new Intl.NumberFormat('ko-KR');
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });

/** Up to 9,999 in full; above that shortened like 12.5K or 2.45M so the pill stays small. */
export const formatCoins = (coins: number) =>
  coins < 10_000 ? full.format(coins) : compact.format(coins);

/** A flat coin in the shop's amber tones with a white rim like the room chips, drawn here so it needs no image file. */
function CoinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 44" aria-hidden="true" className={className}>
      <circle cx="22" cy="22" r="21" fill="#ffffff" />
      <circle cx="22" cy="22" r="17.5" fill="#ffd36a" />
      <circle cx="22" cy="22" r="12.5" fill="none" stroke="#e0a630" strokeWidth="1.8" />
      <path
        d="M26.4 17.6a6.2 6.2 0 1 0 0 8.8"
        fill="none"
        stroke="#8a5a00"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** The coin balance on the room screen: a coin overlapping a dark rounded pill; nothing until it has loaded. */
export function CoinChip({ className }: { className?: string }) {
  const wallet = useWallet();
  if (!wallet.data) return null;
  const balance = wallet.data.balance;
  return (
    <p
      className={cn('flex items-center', className)}
      aria-label={`보유 코인 ${full.format(balance)}`}
    >
      <CoinIcon className="relative z-10 size-11 drop-shadow-[0_4px_6px_rgb(31_51_71/0.18)]" />
      <span className="-ml-5 flex h-9 min-w-20 items-center rounded-full bg-[#1f2e3b]/85 pr-4.5 pl-7 text-[15px] font-bold text-white tabular-nums shadow-[0_8px_12px_rgb(31_51_71/0.1)]">
        {formatCoins(balance)}
      </span>
    </p>
  );
}
