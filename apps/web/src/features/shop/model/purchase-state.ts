import type { ShopItem } from './shop-catalog';

export type PurchaseState =
  { kind: 'loading' } | { kind: 'owned' } | { kind: 'short'; missing: number } | { kind: 'ready' };

/** Whether an item can be bought now; a package counts as owned once all of it is owned. */
export function purchaseState(
  item: ShopItem,
  wallet: { balance: number; owned: readonly string[] } | undefined,
): PurchaseState {
  if (!wallet) return { kind: 'loading' };
  const owned = new Set(wallet.owned);
  if ([item.id, ...(item.includes ?? [])].every((id) => owned.has(id))) return { kind: 'owned' };
  if (wallet.balance < item.price) return { kind: 'short', missing: item.price - wallet.balance };
  return { kind: 'ready' };
}
