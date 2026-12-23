'use client';

import { useCallback, useState } from 'react';

import { DESIGN_ITEMS, ROOM_SLOTS, designItem, type DesignItem } from '@/entities/room-design';

export type ShopTab = 'set' | 'wall' | 'furniture';

export const SHOP_TABS: readonly { id: ShopTab; label: string }[] = [
  { id: 'set', label: '세트' },
  { id: 'wall', label: '벽지·배경' },
  { id: 'furniture', label: '가구' },
];

const tabOf = (item: DesignItem): ShopTab =>
  !item.slot ? 'set' : item.slot === 'wall' || item.slot === 'sky' ? 'wall' : 'furniture';

/** A tab's goods, grouped by the part of the room they change. */
export function goodsOf(tab: ShopTab) {
  const goods = DESIGN_ITEMS.filter((item) => tabOf(item) === tab);
  if (tab === 'set') return [{ id: 'set', label: '방 전체', goods }];
  return ROOM_SLOTS.map((slot) => ({
    id: slot.id,
    label: slot.label,
    goods: goods.filter((item) => item.slot === slot.id),
  })).filter((group) => group.goods.length);
}

/** Open tab and the item being tried on; nothing picked shows the room as it is. */
export function useShopSelection() {
  const [tab, setTab] = useState<ShopTab>('set');
  const [picked, setPicked] = useState<string | null>(null);
  const clear = useCallback(() => setPicked(null), []);
  return {
    tab,
    setTab: (next: ShopTab) => {
      setTab(next);
      setPicked(null);
    },
    item: picked ? designItem(picked) : undefined,
    pick: setPicked,
    clear,
  };
}

export type ShopSelection = ReturnType<typeof useShopSelection>;
