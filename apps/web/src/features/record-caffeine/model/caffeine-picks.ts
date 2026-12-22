/** A catalog drink chosen in the grid and how many of it to record. */
export interface CaffeinePick {
  id: string;
  quantity: number;
}

export const MAX_PICK_QUANTITY = 10;

/**
 * Clicking a chosen drink again takes it out; a new drink is added below the others.
 * Editing a record keeps a single drink, so a new choice replaces the old one.
 */
export function togglePick(
  picks: readonly CaffeinePick[],
  id: string,
  single: boolean,
): CaffeinePick[] {
  if (picks.some((pick) => pick.id === id)) return picks.filter((pick) => pick.id !== id);
  const added = { id, quantity: 1 };
  return single ? [added] : [...picks, added];
}

export function setPickQuantity(
  picks: readonly CaffeinePick[],
  id: string,
  quantity: number,
): CaffeinePick[] {
  const value = Math.min(MAX_PICK_QUANTITY, Math.max(1, Math.trunc(quantity)));
  return picks.map((pick) => (pick.id === id ? { ...pick, quantity: value } : pick));
}

/** What is left to save after a partly failed save; `saved` is counted per pick, in order. */
export function remainingPicks(
  picks: readonly CaffeinePick[],
  saved: readonly number[],
): CaffeinePick[] {
  return picks
    .map((pick, index) => ({ ...pick, quantity: pick.quantity - (saved[index] ?? 0) }))
    .filter((pick) => pick.quantity > 0);
}
