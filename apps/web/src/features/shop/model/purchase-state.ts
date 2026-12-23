import type { DesignItem } from '@/entities/room-design';

export type PurchaseState =
  { kind: 'loading' } | { kind: 'owned' } | { kind: 'short'; missing: number } | { kind: 'ready' };

/** The single designs an item gives: itself, or a set's contents. */
const givesOf = (item: DesignItem) => (item.includes?.length ? item.includes : [item.id]);

/**
 * Whether the room wears the item now; a set only while all of its designs are on. A server from
 * before room designs sends no list, which means nothing is worn.
 */
export const isWorn = (item: DesignItem, equipped: readonly string[] | undefined) =>
  givesOf(item).every((id) => equipped?.includes(id) ?? false);

/** Whether an item can be bought now; a package gives only its contents, so it counts as owned
 * once all of them are, however they were bought. Matches the server's alreadyOwned. */
export function purchaseState(
  item: DesignItem,
  wallet: { balance: number; owned: readonly string[] } | undefined,
): PurchaseState {
  if (!wallet) return { kind: 'loading' };
  const owned = new Set(wallet.owned);
  if (givesOf(item).every((id) => owned.has(id))) return { kind: 'owned' };
  if (wallet.balance < item.price) return { kind: 'short', missing: item.price - wallet.balance };
  return { kind: 'ready' };
}
