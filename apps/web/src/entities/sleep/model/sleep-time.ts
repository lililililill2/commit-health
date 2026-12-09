export const sleepTimeOptions = Array.from({ length: 96 }, (_, index) => {
  const minutes = index * 15;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
});

export function sleepDuration(bedtime: string, wakeTime: string): number | null {
  if (!sleepTimeOptions.includes(bedtime) || !sleepTimeOptions.includes(wakeTime)) return null;
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const duration = (minutes(wakeTime) - minutes(bedtime) + 1_440) % 1_440;
  return duration === 0 ? null : duration;
}

export function formatSleepDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [hours ? `${hours}시간` : '', remainder ? `${remainder}분` : ''].filter(Boolean).join(' ');
}

const timeFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function formatSleepTime(value: string): string {
  return timeFormat.format(new Date(value));
}

export function shiftSleepTime(value: string, delta: number): string {
  const index = sleepTimeOptions.indexOf(value);
  if (index < 0 || !Number.isInteger(delta / 15)) return value;
  return sleepTimeOptions[(((index + delta / 15) % 96) + 96) % 96];
}

/** The night the sleep timeline draws: 18:00 one day to 12:00 the next. */
export const SLEEP_WINDOW = { startHour: 18, hours: 18 } as const;

/**
 * Where a sleep sits on the 18:00–12:00 timeline, as fractions from 0 to 1.
 * Parts outside the window are clipped, so a long or daytime sleep still draws.
 */
export function sleepSpan(
  bedtime: string,
  wakeTime: string,
): { start: number; end: number } | null {
  const duration = sleepDuration(bedtime, wakeTime);
  if (duration === null) return null;
  const windowMinutes = SLEEP_WINDOW.hours * 60;
  const minutes = Number(bedtime.slice(0, 2)) * 60 + Number(bedtime.slice(3));
  let offset = (minutes - SLEEP_WINDOW.startHour * 60 + 1_440) % 1_440;
  // Bedtimes after noon but before 18:00 start before the window.
  if (offset > windowMinutes) offset -= 1_440;
  const clip = (value: number) => Math.min(1, Math.max(0, value / windowMinutes));
  return { start: clip(offset), end: clip(offset + duration) };
}
