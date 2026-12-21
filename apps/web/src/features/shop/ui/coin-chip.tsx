'use client';

import { useWallet } from '../model/wallet';

const format = new Intl.NumberFormat('ko-KR');

/** The coin balance beside the room's shop button. */
export function CoinChip({ className }: { className?: string }) {
  const wallet = useWallet();
  if (!wallet.data) return null;
  return (
    <p className={className} aria-label={`보유 코인 ${format.format(wallet.data.balance)}`}>
      <span aria-hidden="true" className="mr-1.5 inline-block size-2.5 rounded-full bg-[#f2b72f]" />
      {format.format(wallet.data.balance)}
    </p>
  );
}
