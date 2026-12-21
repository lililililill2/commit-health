'use client';

import { useWallet } from '../model/wallet';

const format = new Intl.NumberFormat('ko-KR');

/** The coin balance, shown in the room's name tag; nothing until it has loaded. */
export function CoinChip({ className }: { className?: string }) {
  const wallet = useWallet();
  if (!wallet.data) return null;
  return (
    <span className={className}>
      <span aria-hidden="true" className="size-2.5 rounded-full bg-[#f2b72f]" />
      <span className="text-[#55656f]">코인</span>
      <span className="font-bold text-[#1f2e3b] tabular-nums">
        {format.format(wallet.data.balance)}
      </span>
    </span>
  );
}
