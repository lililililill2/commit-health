'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';

import { cn } from '@/shared/lib';

import { coinReasons, type CoinReason } from '../model/coin-reasons';
import { useWallet, type Wallet } from '../model/wallet';
import { CoinGuide } from './coin-guide';

const COUNT_MS = 600;
const SHOW_MS = 2_600;
const FADE_MS = 300;

const full = new Intl.NumberFormat('ko-KR');
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 });

/** Up to 9,999 in full; above that shortened like 12.5K or 2.45M so the pill stays small. */
export const formatCoins = (coins: number) =>
  coins < 10_000 ? full.format(coins) : compact.format(coins);

/** A blue coin in the app's accent tones drawn here so it needs no image file. */
function CoinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 44 44" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id="coin-blue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7cbde3" />
          <stop offset="1" stopColor="#397ea9" />
        </linearGradient>
      </defs>
      <circle cx="22" cy="22" r="21" fill="url(#coin-blue)" />
      <circle
        cx="22"
        cy="22"
        r="15.5"
        fill="none"
        stroke="#d4e8ed"
        strokeOpacity="0.7"
        strokeWidth="1.6"
      />
      <path
        d="M25.5 18.5a5 5 0 1 0 0 7"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

type Burst = { id: number; reasons: CoinReason[]; leaving: boolean };

/**
 * The coin balance on the room screen: a blue coin joined to a deep blue pill; nothing until it
 * has loaded. When coins are earned the number counts up, the coin pops and a small note says
 * why, then fades. Loading the page or spending coins does neither. Pressing it lists the ways to
 * earn coins.
 */
export function CoinChip({ className }: { className?: string }) {
  const wallet = useWallet();
  const previous = useRef<Wallet | undefined>(undefined);
  const number = useRef<HTMLSpanElement>(null);
  const [burst, setBurst] = useState<Burst>();
  const guideId = useId();
  const [guideOpen, setGuideOpen] = useState(false);
  const guide = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const before = previous.current;
    const after = wallet.data;
    previous.current = after;
    // The count-up writes the text node directly, so React may still hold an older string there;
    // put the real balance back on every change, including ones that earn nothing.
    const text = number.current?.firstChild;
    if (text && after) text.nodeValue = formatCoins(after.balance);
    if (!before || !after) return;
    const reasons = coinReasons(before, after);
    if (!reasons.length) return;

    const id = Date.now();
    setBurst({ id, reasons, leaving: false });
    const fade = window.setTimeout(
      () => setBurst((current) => current && { ...current, leaving: true }),
      SHOW_MS,
    );
    const hide = window.setTimeout(() => setBurst(undefined), SHOW_MS + FADE_MS);

    // Count the text node React rendered up from the old balance, without a state update a frame.
    let frame = 0;
    if (text && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / COUNT_MS);
        const eased = 1 - (1 - t) ** 3;
        text.nodeValue = formatCoins(
          Math.round(before.balance + (after.balance - before.balance) * eased),
        );
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(hide);
      cancelAnimationFrame(frame);
      if (text) text.nodeValue = formatCoins(after.balance);
    };
  }, [wallet.data]);

  if (!wallet.data) return null;
  const balance = wallet.data.balance;
  return (
    <div
      className={cn('relative', className)}
      onKeyDown={(event) => {
        // Esc closes only the guide, not the shop or bag open behind it.
        if (event.key === 'Escape' && guide.current?.matches(':popover-open'))
          event.stopPropagation();
      }}
    >
      <button
        type="button"
        popoverTarget={guideId}
        aria-label={`보유 코인 ${full.format(balance)}, 코인 얻는 방법 보기`}
        onClick={(event) => {
          // The popover sits in the top layer, so it is placed under the chip by hand.
          const box = event.currentTarget.getBoundingClientRect();
          if (!guide.current) return;
          guide.current.style.left = `${box.left}px`;
          guide.current.style.top = `${box.bottom + 10}px`;
        }}
        className="group flex cursor-pointer items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
      >
        <CoinIcon
          key={burst?.id}
          className="relative z-10 size-9 drop-shadow-[0_2px_3px_rgb(31_51_71/0.2)] transition-transform duration-500 ease-out motion-reduce:transition-none starting:scale-125"
        />
        <span className="-ml-[18px] flex h-8 items-center gap-2 rounded-r-full bg-[#2f6c92] pr-1.5 pl-6 text-sm font-bold text-white tabular-nums shadow-[0_4px_8px_rgb(31_51_71/0.12)]">
          <span ref={number}>{formatCoins(balance)}</span>
          <svg
            viewBox="0 0 20 20"
            aria-hidden="true"
            className={cn(
              'size-5 rounded-full bg-white/20 transition-[rotate,background-color] duration-300 ease-out group-hover:bg-white/35 motion-reduce:transition-none',
              guideOpen && 'rotate-45',
            )}
          >
            <path
              d="M10 5.5v9M5.5 10h9"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </button>
      <CoinGuide
        ref={guide}
        id={guideId}
        rule={wallet.data.rule}
        target={wallet.data.today.target}
        onToggle={setGuideOpen}
      />
      {burst && (
        <div
          key={burst.id}
          role="status"
          className={cn(
            'pointer-events-none absolute top-full left-0 z-20 mt-2 rounded-xl bg-white px-3 py-2 text-[13px] whitespace-nowrap shadow-[0_8px_16px_rgb(31_51_71/0.14)] transition duration-300 ease-out motion-reduce:transition-none starting:-translate-y-1 starting:opacity-0',
            burst.leaving && 'opacity-0',
          )}
        >
          {burst.reasons.map((reason) => (
            <p key={reason.label} className="flex justify-between gap-3">
              <span className="text-[#55656f]">{reason.label}</span>
              <span className="font-bold text-[#2f6c92] tabular-nums">+{reason.coins}</span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
