import type { Wallet } from './wallet';

export interface CoinReason {
  label: string;
  coins: number;
}

const steps = new Intl.NumberFormat('ko-KR');

/**
 * Why the coins went up between two wallet readings, worked out from today's counts the server
 * sends. Whatever today's counts do not explain (an opened friend reminder) is a gift. Empty when
 * nothing was earned, as after a purchase.
 */
export function coinReasons(before: Wallet, after: Wallet): CoinReason[] {
  const gained = after.earned - before.earned;
  if (gained <= 0) return [];
  const reasons: CoinReason[] = [];
  const records = after.today.records - before.today.records;
  if (records > 0) reasons.push({ label: '기록', coins: records * after.rule.perRecord });
  if (after.today.bonus && !before.today.bonus)
    reasons.push({ label: '목표 달성', coins: after.rule.goalBonus });
  const stepCoins = after.today.stepCoins - before.today.stepCoins;
  if (stepCoins > 0)
    reasons.push({ label: `걸음 ${steps.format(after.today.steps)}보`, coins: stepCoins });
  if (after.today.retrospective && !before.today.retrospective)
    reasons.push({ label: '회고 듣기', coins: after.rule.retrospective });
  const rest = gained - reasons.reduce((sum, reason) => sum + reason.coins, 0);
  if (rest > 0) reasons.push({ label: reasons.length ? '그 밖에' : '친구 선물', coins: rest });
  return reasons.length ? reasons : [{ label: '코인', coins: gained }];
}
