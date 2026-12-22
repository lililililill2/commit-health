/** Periods the character can look back over, as the server names them. */
export const RETRO_PERIODS = [
  { period: 'day', label: '지난 하루', range: '어제' },
  { period: 'week', label: '지난 일주일', range: '최근 7일' },
  { period: 'month', label: '지난 한 달', range: '최근 30일' },
] as const;
export type RetroPeriod = (typeof RETRO_PERIODS)[number]['period'];

const storageKey = (userId: string) => `commit-health:retrospective-seen:${userId}`;

/** Today's date in Korea (YYYY-MM-DD): the retrospective changes once a day. */
export const koreanToday = (now = new Date()) =>
  new Date(now.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);

/**
 * True when the user already talked to the character today, so the [ ! ] bubble stays away.
 * Kept per browser; blocked storage just shows the bubble again.
 */
export function hasSeenRetrospective(
  storage: Pick<Storage, 'getItem'>,
  userId: string,
  today: string,
) {
  try {
    return storage.getItem(storageKey(userId)) === today;
  } catch {
    return false;
  }
}

export function markRetrospectiveSeen(
  storage: Pick<Storage, 'setItem'>,
  userId: string,
  today: string,
) {
  try {
    storage.setItem(storageKey(userId), today);
  } catch {
    // Without storage the bubble simply comes back next visit.
  }
}
