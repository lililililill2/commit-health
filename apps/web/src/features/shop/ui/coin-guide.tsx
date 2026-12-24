import type { Ref } from 'react';

import type { Wallet } from '../model/wallet';

const number = new Intl.NumberFormat('ko-KR');

/** How coins are earned, with the server's own amounts; a native popover opened by the coin chip. */
export function CoinGuide({
  ref,
  id,
  rule,
  target,
  onToggle,
}: {
  ref: Ref<HTMLDivElement>;
  id: string;
  rule: Wallet['rule'];
  /** Daily record target from the profile. */
  target: number;
  onToggle: (open: boolean) => void;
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
      onToggle={(event) => onToggle(event.newState === 'open')}
      role="dialog"
      aria-labelledby={`${id}-title`}
      // Grows out of the chip and shrinks back into it; `overlay` keeps it on top while closing.
      className="fixed inset-auto w-68 origin-top-left -translate-y-2 scale-75 rounded-[20px] bg-white p-5 text-[#1f2d3a] opacity-0 shadow-[0_12px_32px_rgb(31_51_71/0.2)] transition-[opacity,scale,translate,display,overlay] transition-discrete duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)] open:translate-y-0 open:scale-100 open:opacity-100 motion-reduce:transition-none starting:open:-translate-y-2 starting:open:scale-75 starting:open:opacity-0"
    >
      <h2 id={`${id}-title`} className="text-[15px] font-bold">
        코인 얻는 방법
      </h2>
      <ul className="mt-3 space-y-2 text-sm">
        {ways.map((way, index) => (
          <li
            key={way.label}
            style={{ transitionDelay: `${80 + index * 40}ms` }}
            className="flex justify-between gap-3 transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none starting:translate-y-2 starting:opacity-0"
          >
            <span className="text-[#4a5f69]">{way.label}</span>
            <span className="font-bold text-[#2f6c92] tabular-nums">+{way.coins}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
