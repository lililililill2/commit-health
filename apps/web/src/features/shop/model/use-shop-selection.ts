'use client';

import { useCallback, useState } from 'react';

import { CHARACTER_ITEMS, characterItem } from '@/entities/profile';
import {
  DESIGN_ITEMS,
  ROOM_SLOTS,
  designItem,
  type DesignItem,
  type RoomSlot,
} from '@/entities/room-design';

export type ShopTab = 'set' | 'world' | 'shell' | 'furniture' | 'small' | 'pet';

export const SHOP_TABS: readonly { id: ShopTab; label: string }[] = [
  { id: 'set', label: '세트' },
  { id: 'world', label: '배경' },
  { id: 'shell', label: '벽·바닥' },
  { id: 'furniture', label: '가구' },
  { id: 'small', label: '소품' },
  { id: 'pet', label: '펫' },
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
  pet: 'pet',
};

interface GoodsGroup {
  id: string;
  label: string;
  goods: readonly DesignItem[];
}

/** A tab's goods, grouped by the part of the room they change; character props come first. */
export function goodsOf(tab: ShopTab): GoodsGroup[] {
  if (tab === 'set')
    return [{ id: 'set', label: '방 전체', goods: DESIGN_ITEMS.filter((item) => !item.slot) }];
  const groups = ROOM_SLOTS.filter((slot) => TAB_OF[slot.id] === tab).map((slot) => ({
    id: slot.id,
    label: slot.label,
    goods: DESIGN_ITEMS.filter((item) => item.slot === slot.id),
  }));
  return tab === 'small'
    ? [{ id: 'character', label: '캐릭터 소품', goods: CHARACTER_ITEMS }, ...groups]
    : groups;
}

/** Open tab and the item being tried on; nothing picked shows the room as it is. */
export function useShopSelection() {
  const [tab, setTab] = useState<ShopTab>('set');
  const [picked, setPicked] = useState<string | null>(null);
  const clear = useCallback(() => setPicked(null), []);
  const item: DesignItem | undefined = picked
    ? (characterItem(picked) ?? designItem(picked))
    : undefined;
  return {
    tab,
    setTab: (next: ShopTab) => {
      setTab(next);
      setPicked(null);
    },
    item,
    pick: setPicked,
    clear,
  };
}

export type ShopSelection = ReturnType<typeof useShopSelection>;
