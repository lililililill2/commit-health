'use client';

import { useState } from 'react';

import { itemsOf, previewLayers, type ShopTab } from './shop-catalog';

/** Open tab and the goods picked in each tab; the room preview reads `clear` from it. */
export function useShopSelection() {
  const [tab, setTab] = useState<ShopTab>('cosmetic');
  const [picked, setPicked] = useState<Partial<Record<ShopTab, string>>>({});
  const goods = itemsOf(tab);
  const item = goods.find((good) => good.id === picked[tab]) ?? goods[0];
  return {
    tab,
    setTab,
    goods,
    item,
    clear: previewLayers(tab, item),
    pick: (id: string) => setPicked((current) => ({ ...current, [tab]: id })),
  };
}

export type ShopSelection = ReturnType<typeof useShopSelection>;
