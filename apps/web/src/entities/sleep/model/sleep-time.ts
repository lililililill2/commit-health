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

/**
 * Hour choices for the sleep pickers, starting at 20:00 so a usual night (20:00 to 07:00 the next
 * morning) reads top to bottom without wrapping. The daytime hours follow, so naps and late wake
 * times can still be picked.
 */
export const sleepHourOptions = Array.from({ length: 24 }, (_, index) =>
  String((20 + index) % 24).padStart(2, '0'),
);

const DEFAULT_WAKE_TIME = '07:00';
const DEFAULT_BEDTIME = '23:00';

/**
 * Starting times for a new sleep record: waking at 07:00 after the goal length, so a typical
 * night needs only a small adjustment. Without a usable goal it falls back to 23:00–07:00.
 */
export function suggestedSleepTimes(goalMinutes?: number): { bedtime: string; wakeTime: string } {
  const steps = goalMinutes === undefined ? NaN : Math.round(goalMinutes / 15);
  if (!Number.isInteger(steps) || steps <= 0 || steps >= 96)
    return { bedtime: DEFAULT_BEDTIME, wakeTime: DEFAULT_WAKE_TIME };
  return {
    bedtime: shiftSleepTime(DEFAULT_WAKE_TIME, -steps * 15),
    wakeTime: DEFAULT_WAKE_TIME,
  };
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
