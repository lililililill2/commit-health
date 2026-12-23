'use client';

import { useCallback, useState } from 'react';

import { DESIGN_ITEMS, ROOM_SLOTS, designItem, type RoomSlot } from '@/entities/room-design';

export type ShopTab = 'set' | 'world' | 'shell' | 'furniture' | 'small';

export const SHOP_TABS: readonly { id: ShopTab; label: string }[] = [
  { id: 'set', label: '세트' },
  { id: 'world', label: '배경' },
  { id: 'shell', label: '벽·바닥' },
  { id: 'furniture', label: '가구' },
  { id: 'small', label: '소품' },
];

const TAB_OF: Record<RoomSlot, ShopTab> = {
  world: 'world',
  wall: 'shell',
  floor: 'shell',
  bed: 'furniture',
  desk: 'furniture',
  shelf: 'furniture',
  table: 'furniture',
  coffee: 'furniture',
  living: 'furniture',
  rug: 'small',
  plant: 'small',
};

/** A tab's goods, grouped by the part of the room they change. */
export function goodsOf(tab: ShopTab) {
  if (tab === 'set')
    return [{ id: 'set', label: '방 전체', goods: DESIGN_ITEMS.filter((item) => !item.slot) }];
  return ROOM_SLOTS.filter((slot) => TAB_OF[slot.id] === tab).map((slot) => ({
    id: slot.id,
    label: slot.label,
    goods: DESIGN_ITEMS.filter((item) => item.slot === slot.id),
  }));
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
