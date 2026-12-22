'use client';

import { cn } from '@/shared/lib';

import { useWallet } from '../model/wallet';

const full = new Intl.NumberFormat('ko-KR');
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });

/** Up to 9,999 in full; above that shortened like 12.5K or 2.45M so the pill stays small. */
export const formatCoins = (coins: number) =>
  coins < 10_000 ? full.format(coins) : compact.format(coins);

/** A blue coin in the app's accent tones with a white rim like the room chips, drawn here so it needs no image file. */
function CoinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 44" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="coin-blue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7cbde3" />
          <stop offset="1" stopColor="#397ea9" />
        </linearGradient>
      </defs>
      <circle cx="22" cy="22" r="21" fill="#ffffff" />
      <circle cx="22" cy="22" r="17.5" fill="url(#coin-blue)" />
      <circle
        cx="22"
        cy="22"
        r="12.5"
        fill="none"
        stroke="#d4e8ed"
        strokeOpacity="0.7"
        strokeWidth="1.6"
      />
      <path
        d="M26.4 17.6a6.2 6.2 0 1 0 0 8.8"
        fill="none"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** The coin balance on the room screen: a blue coin overlapping a deep blue pill; nothing until it has loaded. */
export function CoinChip({ className }: { className?: string }) {
  const wallet = useWallet();
  if (!wallet.data) return null;
  const balance = wallet.data.balance;
  return (
    <p
      className={cn('flex items-center', className)}
      aria-label={`보유 코인 ${full.format(balance)}`}
    >
      <CoinIcon className="relative z-10 size-7 drop-shadow-[0_2px_3px_rgb(31_51_71/0.18)]" />
      <span className="-ml-3.5 flex h-9 min-w-20 items-center rounded-full bg-[#2f6c92] pr-4.5 pl-5.5 text-[15px] font-bold text-white tabular-nums shadow-[0_8px_12px_rgb(31_51_71/0.12)]">
        {formatCoins(balance)}
      </span>
    </p>
  );
}
