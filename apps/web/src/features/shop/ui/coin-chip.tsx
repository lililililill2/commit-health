'use client';

import { cn } from '@/shared/lib';

import { useWallet } from '../model/wallet';

const full = new Intl.NumberFormat('ko-KR');
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });

/** Up to 9,999 in full; above that shortened like 12.5K or 2.45M so the pill stays small. */
export const formatCoins = (coins: number) =>
  coins < 10_000 ? full.format(coins) : compact.format(coins);

/** A gold coin, drawn here so it needs no image file. */
function CoinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="coin-face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe27a" />
          <stop offset="1" stopColor="#f2a91c" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="18.5" fill="#c97f10" />
      <circle cx="20" cy="19" r="17" fill="url(#coin-face)" />
      <circle cx="20" cy="19" r="12.5" fill="none" stroke="#d9901a" strokeWidth="1.6" />
      <path
        d="M24.6 14.6a6.4 6.4 0 1 0 0 8.8"
        fill="none"
        stroke="#b86e0c"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <ellipse cx="13.5" cy="11" rx="4" ry="2.2" fill="#fff6c8" opacity="0.7" />
    </svg>
  );
}

/** The coin balance pill on the room screen; nothing until it has loaded. */
export function CoinChip({ className }: { className?: string }) {
  const wallet = useWallet();
  if (!wallet.data) return null;
  const balance = wallet.data.balance;
  return (
    <p
      className={cn('relative flex items-center', className)}
      aria-label={`보유 코인 ${full.format(balance)}`}
    >
      <CoinIcon className="relative z-10 size-10 drop-shadow-[0_2px_2px_rgb(0_0_0/0.25)]" />
      <span className="-ml-5 flex h-8 min-w-20 items-center rounded-full bg-[#24323f]/88 pr-4 pl-7 text-[15px] font-extrabold text-white tabular-nums shadow-[inset_0_2px_0_rgb(255_255_255/0.12),0_4px_10px_rgb(31_51_71/0.2)]">
        {formatCoins(balance)}
      </span>
    </p>
  );
}
