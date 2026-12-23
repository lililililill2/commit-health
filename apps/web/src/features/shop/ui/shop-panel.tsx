'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

import { characterItem, type Avatar } from '@/entities/profile';
import { designItem, thumbnailOf, type DesignItem } from '@/entities/room-design';
import { cn } from '@/shared/lib';

import { isWorn, purchaseState } from '../model/purchase-state';
import { SHOP_TABS, goodsOf, type ShopSelection } from '../model/use-shop-selection';
import { purchaseError, useEquip, usePurchase, useWallet } from '../model/wallet';

const price = new Intl.NumberFormat('ko-KR');

/** How buying, using and putting away reads for each kind of goods. */
const WORDS = {
  room: {
    buy: '구매하기',
    bought: '구매 완료! 방에 바로 적용했어요.',
    use: '방에 적용하기',
    used: '방에 적용했어요.',
    remove: '방에서 빼기',
    removed: '방에서 뺐어요.',
    using: '적용 중',
  },
  character: {
    buy: '구매하기',
    bought: '구매 완료! 캐릭터가 바로 착용했어요.',
    use: '착용하기',
    used: '착용했어요.',
    remove: '벗기',
    removed: '벗었어요.',
    using: '착용 중',
  },
  pet: {
    buy: '데려오기',
    bought: '이제 한 식구예요! 캐릭터를 따라다녀요.',
    use: '방으로 부르기',
    used: '방으로 불렀어요.',
    remove: '쉬러 보내기',
    removed: '쉬러 갔어요.',
    using: '함께 있는 중',
  },
};
const wordsOf = (good: DesignItem) =>
  characterItem(good.id) ? WORDS.character : good.slot === 'pet' ? WORDS.pet : WORDS.room;

/** What a set's designs would cost one by one. */
const separatePrice = (item: DesignItem) =>
  (item.includes ?? []).reduce((sum, id) => sum + (designItem(id)?.price ?? 0), 0);

/**
 * Shop beside the room: slides in from the right (from the bottom on phones) while the stage
 * moves the room aside and uses it as the preview.
 */
export function ShopPanel({
  selection,
  head,
  closing,
  onClose,
  onClosed,
  onPeek,
}: {
  selection: ShopSelection;
  /** Head prop the character wears. */
  head: Avatar['head'];
  /** True while the panel slides out; `onClosed` fires when it is gone. */
  closing: boolean;
  onClose: () => void;
  onClosed: () => void;
  /** The pointer or focus is on an item, so it may be tried on next. */
  onPeek: (id: string) => void;
}) {
  const { tab, setTab, item, pick, clear } = selection;
  const heading = useRef<HTMLHeadingElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const wallet = useWallet();
  const purchase = usePurchase();
  const equip = useEquip();
  const [notice, setNotice] = useState<string | null>(null);
  const state = item && purchaseState(item, wallet.data);
  const wears = (good: DesignItem) =>
    characterItem(good.id) ? good.id === head : isWorn(good, wallet.data?.equipped);
  const worn = Boolean(item && wears(item));
  const pending = purchase.isPending || equip.isPending;
  const error = purchase.error ?? equip.error;

  function choose(next: () => void) {
    purchase.reset();
    equip.reset();
    setNotice(null);
    next();
  }

  function act(chosen: DesignItem) {
    const words = wordsOf(chosen);
    choose(() => undefined);
    if (state?.kind === 'ready')
      purchase.mutate(chosen.id, {
        onSuccess: () => setNotice(`${chosen.name}, ${words.bought}`),
      });
    else {
      equip.mutate(
        { itemId: chosen.id, on: !worn },
        {
          onSuccess: () => setNotice(`${chosen.name}, ${worn ? words.removed : words.used}`),
        },
      );
      // Still trying it on would hide that it is gone.
      if (worn) clear();
    }
  }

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
    choose(() => setTab(SHOP_TABS[next].id));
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
        'rounded-[28px] border border-white/80 bg-gradient-to-b from-white/90 to-white/95 text-[#1f2d3a] shadow-[-12px_0_48px_rgb(57_126_169/0.2),inset_0_1px_0_rgb(255_255_255/0.95)] backdrop-blur-2xl backdrop-saturate-50 not-supports-[backdrop-filter:blur(1px)]:bg-white/95 not-supports-[backdrop-filter:blur(1px)]:bg-none',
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
          <p className="text-[13px] text-[#55656f]">상품을 누르면 미리 입혀 볼 수 있어요.</p>
        </div>
        <div className="shrink-0 text-right" aria-live="polite">
          <p className="rounded-full bg-[#e3f0f7] px-3.5 py-1.5 text-sm font-bold text-[#2f6c92] tabular-nums">
            {wallet.data ? `${price.format(wallet.data.balance)} 코인` : '코인 확인 중…'}
          </p>
          {wallet.data && (
            <p className="mt-1 text-[12px] text-[#55656f]">
              오늘 +{wallet.data.today.coins + wallet.data.today.stepCoins}
              {wallet.data.today.bonus && ' · 목표 보너스'}
            </p>
          )}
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
        className="mx-5 flex gap-1 border-b border-[#dfe8ea] sm:mx-8"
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
            disabled={pending}
            onClick={() => choose(() => setTab(entry.id))}
            className={cn(
              '-mb-px min-h-11 flex-auto cursor-pointer border-b-2 px-1 text-sm font-medium whitespace-nowrap sm:flex-none sm:px-3 focus-visible:rounded-md focus-visible:outline-2 focus-visible:outline-[#397ea9]',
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
        {goodsOf(tab).map((group) => (
          <section key={group.id} aria-labelledby={`shop-group-${group.id}`} className="mb-5">
            <h3 id={`shop-group-${group.id}`} className="mb-2 text-[13px] font-bold text-[#55656f]">
              {group.label}
            </h3>
            <ul className="grid grid-cols-2 gap-2.5 p-0.5">
              {group.goods.map((good) => (
                <li key={good.id} className="min-w-0">
                  <button
                    type="button"
                    aria-pressed={good.id === item?.id}
                    disabled={pending}
                    onPointerEnter={() => onPeek(good.id)}
                    onFocus={() => onPeek(good.id)}
                    onClick={() => choose(() => pick(good.id))}
                    className={cn(
                      'flex h-full w-full cursor-pointer flex-col gap-2 rounded-xl border bg-white p-2.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#397ea9]',
                      good.id === item?.id
                        ? 'border-[#397ea9] bg-[#e3eef5]'
                        : 'border-[#c9d6da] hover:border-[#397ea9]/60',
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
                    <span className="leading-5 font-medium break-keep">{good.name}</span>
                    <span className="mt-auto text-xs text-[#55656f] tabular-nums">
                      {wears(good) ? (
                        <span className="font-bold text-[#2f6c92]">{wordsOf(good).using}</span>
                      ) : purchaseState(good, wallet.data).kind === 'owned' ? (
                        <span className="font-bold text-[#2f7d57]">보유 중</span>
                      ) : (
                        `${price.format(good.price)} 코인`
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <div className="space-y-3 border-t border-[#dfe8ea] px-5 pt-4 pb-5 sm:px-8 sm:pb-8">
        {item && state && (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-bold">{item.name}</p>
              {state.kind !== 'owned' && (
                <p className="text-sm tabular-nums">
                  {item.includes && (
                    <span className="mr-2 text-[#8a9aa2] line-through">
                      {price.format(separatePrice(item))}
                    </span>
                  )}
                  <span className="font-bold text-[#2f6c92]">{price.format(item.price)} 코인</span>
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={pending || state.kind === 'loading' || state.kind === 'short'}
              onClick={() => act(item)}
              className={cn(
                'flex h-12 w-full cursor-pointer items-center justify-center rounded-[14px] text-base font-bold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#397ea9] disabled:cursor-default disabled:opacity-50',
                worn
                  ? 'bg-[#e3eef5] text-[#2f6c92] hover:bg-[#d5e5ef]'
                  : 'bg-[#397ea9] text-white hover:bg-[#2f6c92]',
              )}
            >
              {purchase.isPending
                ? '구매하는 중…'
                : equip.isPending
                  ? '바꾸는 중…'
                  : worn
                    ? wordsOf(item).remove
                    : state.kind === 'owned'
                      ? wordsOf(item).use
                      : state.kind === 'short'
                        ? `${price.format(state.missing)} 코인이 더 필요해요`
                        : state.kind === 'loading'
                          ? '코인 확인 중…'
                          : `${price.format(item.price)} 코인으로 ${wordsOf(item).buy}`}
            </button>
          </>
        )}
        <p role="status" className="text-xs text-[#55656f]">
          {error
            ? purchaseError(error)
            : (notice ??
              (wallet.data
                ? `기록 하나에 ${wallet.data.rule.perRecord}코인, 하루 목표를 채우면 ${wallet.data.rule.goalBonus}코인, 걸음 ${wallet.data.rule.steps.map((tier) => tier.steps.toLocaleString('ko-KR')).join(' · ')}보마다 코인을 더 받아요.`
                : wallet.isError
                  ? '코인을 불러오지 못했어요.'
                  : ''))}
        </p>
      </div>
    </aside>
  );
}
