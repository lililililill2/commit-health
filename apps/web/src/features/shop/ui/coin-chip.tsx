'use client';

import { cn } from '@/shared/lib';

import { useWallet } from '../model/wallet';

const full = new Intl.NumberFormat('ko-KR');
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });

/** Up to 9,999 in full; above that shortened like 12.5K or 2.45M so the pill stays small. */
export const formatCoins = (coins: number) =>
  coins < 10_000 ? full.format(coins) : compact.format(coins);

/** A flat coin in the shop's amber tones, drawn here so it needs no image file. */
function CoinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="10.5" fill="#ffd36a" stroke="#e0a630" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="6.6" fill="none" stroke="#e0a630" strokeWidth="1.2" />
      <path
        d="M14.4 9.6a3.4 3.4 0 1 0 0 4.8"
        fill="none"
        stroke="#8a5a00"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** The coin balance chip on the room screen, styled like the date chip beside it; nothing until it has loaded. */
export function CoinChip({ className }: { className?: string }) {
  const wallet = useWallet();
  if (!wallet.data) return null;
  const balance = wallet.data.balance;
  return (
    <p
      className={cn(
        'flex h-11 items-center gap-2 rounded-full bg-white py-2.5 pr-4.5 pl-2.5 text-[15px] font-bold text-[#1f2e3b] tabular-nums shadow-[0_8px_12px_rgb(31_51_71/0.1)]',
        className,
      )}
      aria-label={`보유 코인 ${full.format(balance)}`}
    >
      <CoinIcon className="size-6" />
      {formatCoins(balance)}
    </p>
  );
}
