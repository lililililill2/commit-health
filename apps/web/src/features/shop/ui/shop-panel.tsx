'use client';

import Image from 'next/image';
import { useEffect, useRef, type KeyboardEvent } from 'react';

import { cn } from '@/shared/lib';

import {
  PREVIEW_LAYER_LABELS,
  SHOP_TABS,
  packageContents,
  separatePrice,
} from '../model/shop-catalog';
import type { ShopSelection } from '../model/use-shop-selection';

const price = new Intl.NumberFormat('ko-KR');

/**
 * Shop beside the room: slides in from the right (from the bottom on phones) while the stage
 * moves the room aside and uses it as the preview.
 */
export function ShopPanel({
  selection,
  closing,
  onClose,
  onClosed,
}: {
  selection: ShopSelection;
  /** True while the panel slides out; `onClosed` fires when it is gone. */
  closing: boolean;
  onClose: () => void;
  onClosed: () => void;
}) {
  const { tab, setTab, goods, item, clear, pick } = selection;
  const heading = useRef<HTMLHeadingElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const contents = packageContents(item);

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
      aria-labelledby="shop-title"
      onTransitionEnd={(event) => {
        if (closing && event.target === event.currentTarget) onClosed();
      }}
      className={cn(
        'absolute inset-x-3 bottom-3 z-10 flex h-[60dvh] flex-col sm:inset-x-auto sm:top-6 sm:right-6 sm:bottom-6 sm:h-auto sm:w-[min(520px,calc(100%-3rem))]',
        'rounded-[28px] border border-white/80 bg-gradient-to-b from-white/70 to-white/85 text-[#1f2d3a] shadow-[-12px_0_48px_rgb(57_126_169/0.2),inset_0_1px_0_rgb(255_255_255/0.95)] backdrop-blur-2xl backdrop-saturate-50 not-supports-[backdrop-filter:blur(1px)]:bg-white/95 not-supports-[backdrop-filter:blur(1px)]:bg-none',
        'transition-[translate] duration-500 ease-[cubic-bezier(0.33,1,0.68,1)] motion-reduce:transition-none',
        'starting:translate-y-[calc(100%+1rem)] sm:starting:translate-x-[calc(100%+2rem)] sm:starting:translate-y-0',
        closing &&
          'pointer-events-none translate-y-[calc(100%+1rem)] sm:translate-x-[calc(100%+2rem)] sm:translate-y-0',
      )}
    >
      <div className="flex items-start gap-3 px-5 pt-5 pb-3 sm:px-8 sm:pt-8 sm:pb-4">
        <div className="min-w-0 flex-1">
          <h2
            id="shop-title"
            ref={heading}
            tabIndex={-1}
            className="text-xl font-bold outline-none"
          >
            상점
          </h2>
          <p className="text-[13px] text-[#55656f]">
            왼쪽 방에서 고른 상품이 바꾸는 부분만 선명하게 보여요.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="상점 닫기"
          className="cursor-pointer rounded-lg p-2 hover:bg-white/60 focus-visible:outline-2 focus-visible:outline-[#397ea9]"
        >
          <Image src="/room/close.svg" alt="" width={20} height={20} />
        </button>
      </div>

      <div
        role="tablist"
        aria-label="상품 종류"
        onKeyDown={moveTab}
        className="mx-5 flex gap-1 overflow-x-auto border-b border-[#dfe8ea] sm:mx-8"
      >
        {SHOP_TABS.map((entry, index) => (
          <button
            key={entry.id}
            ref={(element) => {
              tabs.current[index] = element;
            }}
            type="button"
            role="tab"
            id={`shop-tab-${entry.id}`}
            aria-selected={entry.id === tab}
            aria-controls="shop-goods"
            tabIndex={entry.id === tab ? 0 : -1}
            onClick={() => setTab(entry.id)}
            className={cn(
              '-mb-px min-h-11 shrink-0 cursor-pointer border-b-2 px-3 text-sm font-medium whitespace-nowrap focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-[#397ea9]',
              entry.id === tab
                ? 'border-[#397ea9] text-[#1f5577]'
                : 'border-transparent text-[#55656f] hover:text-[#1b2a31]',
            )}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <div
        id="shop-goods"
        role="tabpanel"
        aria-labelledby={`shop-tab-${tab}`}
        className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-8"
      >
        <ul className="grid grid-cols-2 gap-2.5 p-0.5 sm:grid-cols-3">
          {goods.map((good) => (
            <li key={good.id} className="min-w-0">
              <button
                type="button"
                aria-pressed={good.id === item.id}
                onClick={() => pick(good.id)}
                className={cn(
                  'flex h-full w-full cursor-pointer flex-col gap-2 rounded-xl border bg-white p-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]',
                  good.id === item.id
                    ? 'border-[#397ea9] bg-[#e3eef5]'
                    : 'border-[#c9d6da] hover:border-[#397ea9]/60',
                )}
              >
                <span aria-hidden="true" className="block aspect-[4/3] rounded-lg bg-[#eef3f4]" />
                <span className="leading-5 font-medium break-keep">{good.name}</span>
                <span className="mt-auto text-xs text-[#55656f] tabular-nums">
                  {price.format(good.price)} 코인
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-3 border-t border-[#dfe8ea] px-5 pt-4 pb-5 sm:px-8 sm:pb-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-bold">{item.name}</p>
          <p className="text-sm tabular-nums">
            {contents.length > 0 && (
              <span className="mr-2 text-[#8a9aa2] line-through">
                {price.format(separatePrice(item))}
              </span>
            )}
            <span className="font-bold text-[#2f6c92]">{price.format(item.price)} 코인</span>
          </p>
        </div>
        <p className="text-[13px] text-[#55656f]">
          {contents.length > 0 && (
            <>구성: {contents.map((content) => content.name).join(', ')} · </>
          )}
          선명하게 보이는 부분: {clear.map((layer) => PREVIEW_LAYER_LABELS[layer]).join(', ')}
        </p>
        <button
          type="button"
          disabled
          className="flex h-12 w-full items-center justify-center rounded-[14px] bg-[#397ea9] text-base font-bold text-white disabled:cursor-default disabled:opacity-50"
        >
          구매 준비 중
        </button>
        <p className="text-xs text-[#55656f]">
          샘플 상품이에요. 실제 모습과 구매는 아직 준비 중이에요.
        </p>
      </div>
    </aside>
  );
}
