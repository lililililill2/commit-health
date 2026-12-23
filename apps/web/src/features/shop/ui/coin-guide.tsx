import type { Ref } from 'react';

import type { Wallet } from '../model/wallet';

const number = new Intl.NumberFormat('ko-KR');

/** How coins are earned, with the server's own amounts; a native popover opened by the coin chip. */
export function CoinGuide({
  ref,
  id,
  rule,
  target,
}: {
  ref: Ref<HTMLDivElement>;
  id: string;
  rule: Wallet['rule'];
  /** Daily record target from the profile. */
  target: number;
}) {
  const ways = [
    { label: '기록 1개', coins: rule.perRecord },
    { label: `하루 목표 ${target}개 달성`, coins: rule.goalBonus },
    ...rule.steps.map((tier) => ({
      label: `걸음 ${number.format(tier.steps)}보`,
      coins: tier.coins,
    })),
    { label: '회고 듣기 (하루 1번)', coins: rule.retrospective },
    { label: '친구에게 선물 받기', coins: rule.gift },
  ];
  return (
    <div
      ref={ref}
      id={id}
      popover="auto"
      role="dialog"
      aria-labelledby={`${id}-title`}
      className="fixed inset-auto w-68 rounded-[20px] bg-white p-5 text-[#1f2d3a] shadow-[0_12px_32px_rgb(31_51_71/0.2)]"
    >
      <h2 id={`${id}-title`} className="text-[15px] font-bold">
        코인 얻는 방법
      </h2>
      <ul className="mt-3 space-y-2 text-sm">
        {ways.map((way) => (
          <li key={way.label} className="flex justify-between gap-3">
            <span className="text-[#4a5f69]">{way.label}</span>
            <span className="font-bold text-[#2f6c92] tabular-nums">+{way.coins}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
