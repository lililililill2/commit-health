'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { thumbnailOf } from '@/entities/room-design';
import { cn } from '@/shared/lib';

import { isWorn, purchaseState } from '../model/purchase-state';
import { SHOP_TABS, goodsOf, type ShopTab } from '../model/use-shop-selection';
import { purchaseError, useEquip, useWallet } from '../model/wallet';

/** Owned designs, sliding up from the bottom: pressing one puts it on the room or takes it off. */
export function BagPanel({
  closing,
  onClose,
  onClosed,
  onPeek,
  onShop,
}: {
  /** True while the panel slides out; `onClosed` fires when it is gone. */
  closing: boolean;
  onClose: () => void;
  onClosed: () => void;
  /** The pointer or focus is on an item, so it may be put on next. */
  onPeek: (id: string) => void;
  onShop: () => void;
}) {
  const [tab, setTab] = useState<ShopTab>('world');
  const heading = useRef<HTMLHeadingElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const wallet = useWallet();
  const equip = useEquip();
  const owned = goodsOf(tab).flatMap((group) =>
    group.goods
      .filter((good) => purchaseState(good, wallet.data).kind === 'owned')
      .map((good) => ({ good, part: group.label })),
  );

  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  useEffect(() => {
    // Without the slide there is no transition end to wait for.
    if (closing && window.matchMedia('(prefers-reduced-motion: reduce)').matches) onClosed();
  }, [closing, onClosed]);

  function moveTab(event: KeyboardEvent<HTMLDivElement>) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const index = SHOP_TABS.findIndex((entry) => entry.id === tab);
    const next = (index + step + SHOP_TABS.length) % SHOP_TABS.length;
    setTab(SHOP_TABS[next].id);
    tabs.current[next]?.focus();
  }

  return (
    <aside
      aria-labelledby="bag-title"
      onTransitionEnd={(event) => {
        if (closing && event.target === event.currentTarget) onClosed();
      }}
      className={cn(
        'absolute inset-x-6 bottom-6 z-10 mx-auto max-w-[960px] rounded-[28px] border border-white/80 bg-white/95 px-6 pt-4 pb-5 text-[#1f2d3a] shadow-[0_-8px_40px_rgb(57_126_169/0.2)] backdrop-blur-2xl',
        'transition-[translate] duration-500 ease-[cubic-bezier(0.33,1,0.68,1)] motion-reduce:transition-none starting:translate-y-[calc(100%+2rem)]',
        closing && 'pointer-events-none translate-y-[calc(100%+2rem)]',
      )}
    >
      <div className="flex items-center gap-5 border-b border-[#dfe8ea]">
        <h2
          id="bag-title"
          ref={heading}
          tabIndex={-1}
          className="text-2xl leading-none outline-none"
        >
          <span role="img" aria-label="배낭">
            🎒
          </span>
        </h2>
        <div role="tablist" aria-label="물건 종류" onKeyDown={moveTab} className="flex gap-1">
          {SHOP_TABS.map((entry, index) => (
            <button
              key={entry.id}
              ref={(element) => {
                tabs.current[index] = element;
              }}
              type="button"
              role="tab"
              id={`bag-tab-${entry.id}`}
              aria-selected={entry.id === tab}
              aria-controls="bag-goods"
              tabIndex={entry.id === tab ? 0 : -1}
              onClick={() => setTab(entry.id)}
              className={cn(
                '-mb-px min-h-11 cursor-pointer border-b-2 px-3 text-sm font-medium whitespace-nowrap focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-[#397ea9]',
                entry.id === tab
                  ? 'border-[#397ea9] text-[#1f5577]'
                  : 'border-transparent text-[#55656f] hover:text-[#1b2a31]',
              )}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <p role="status" className="min-w-0 flex-1 truncate text-right text-xs text-[#55656f]">
          {equip.isError && purchaseError(equip.error)}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="배낭 닫기"
          className="cursor-pointer rounded-lg p-2 hover:bg-[#eef3f4] focus-visible:outline-2 focus-visible:outline-[#397ea9]"
        >
          <Image src="/room/close.svg" alt="" width={20} height={20} />
        </button>
      </div>

      <div
        id="bag-goods"
        role="tabpanel"
        aria-labelledby={`bag-tab-${tab}`}
        className="mt-3 h-[156px]"
      >
        {owned.length ? (
          <ul
            key={tab}
            // A mouse wheel only turns up and down.
            onWheel={(event) => {
              event.currentTarget.scrollLeft += event.deltaY;
            }}
            className="flex h-full gap-2.5 overflow-x-auto overflow-y-hidden p-1 [scrollbar-width:thin]"
          >
            {owned.map(({ good, part }) => {
              const worn = isWorn(good, wallet.data?.equipped);
              return (
                <li key={good.id} className="w-32 shrink-0">
                  <button
                    type="button"
                    aria-pressed={worn}
                    onPointerEnter={() => onPeek(good.id)}
                    onFocus={() => onPeek(good.id)}
                    onClick={() => equip.mutate({ itemId: good.id, on: !worn })}
                    className={cn(
                      'flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]',
                      worn
                        ? 'border-[#397ea9] bg-[#e3eef5]'
                        : 'border-[#c9d6da] bg-white hover:border-[#397ea9]/60',
                    )}
                  >
                    <Image
                      src={thumbnailOf(good)}
                      alt=""
                      width={320}
                      height={200}
                      unoptimized
                      className="aspect-[16/10] w-full rounded-lg bg-[#eef3f4] object-cover"
                    />
                    <span className="truncate text-[13px] font-medium">{good.name}</span>
                    <span
                      className={cn(
                        'text-[11px]',
                        worn ? 'font-bold text-[#2f6c92]' : 'text-[#55656f]',
                      )}
                    >
                      {worn ? '적용 중' : part}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-[#55656f]">
            <p>
              {wallet.data
                ? '여기에는 아직 산 물건이 없어요.'
                : wallet.isError
                  ? '배낭을 불러오지 못했어요.'
                  : '배낭을 여는 중…'}
            </p>
            {wallet.data && (
              <button
                type="button"
                onClick={onShop}
                className="cursor-pointer rounded-xl bg-[#397ea9] px-4 py-2 font-bold text-white hover:bg-[#2f6c92] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9]"
              >
                상점 가기
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
