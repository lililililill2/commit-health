/** Days the server keeps an account after a deletion request; signing in again restores it. */
export const ACCOUNT_RESTORE_DAYS = 30;

/** What the user types to confirm, so a stray click never deletes the account. */
export const DELETE_CONFIRM_TEXT = '탈퇴';

export type AccountNotice = 'deleted' | 'restored';

/** The notice the server or the delete flow asked the home page to show, from `?account=`. */
export function accountNoticeFrom(value: unknown): AccountNotice | null {
  return value === 'deleted' || value === 'restored' ? value : null;
}

/** The same address without `account`, so a reload or shared link does not repeat the notice. */
export function withoutAccountNotice(pathname: string, search: string, hash = ''): string {
  const params = new URLSearchParams(search);
  params.delete('account');
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ''}${hash}`;
}

/** Only the exact word confirms; spaces around it are forgiven. */
export const confirmsDeletion = (typed: string) => typed.trim() === DELETE_CONFIRM_TEXT;

const purgeDay = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

/** The day records are erased if the user asks now, in Korean time. */
export function purgeDayLabel(now: Date): string {
  return purgeDay.format(new Date(now.getTime() + ACCOUNT_RESTORE_DAYS * 86_400_000));
}
