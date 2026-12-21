/** Share of the daily goal reached, 0–100; going past the goal still shows a full bar. */
export function goalPercent(done: number, target: number) {
  if (!(target > 0) || !(done > 0)) return 0;
  return Math.min(100, Math.round((done / target) * 100));
}
