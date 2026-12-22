/** Periods the character can look back over, as the server names them. */
export const RETRO_PERIODS = [
  { period: 'day', label: '지난 하루', range: '어제' },
  { period: 'week', label: '지난 일주일', range: '최근 7일' },
  { period: 'month', label: '지난 한 달', range: '최근 30일' },
] as const;
export type RetroPeriod = (typeof RETRO_PERIODS)[number]['period'];

export interface RetroPeriodStatus {
  period: RetroPeriod;
  /** Enough days with records to look back on. */
  open: boolean;
  /** Days with any record in the period, and how many it needs to open. */
  recorded: number;
  need: number;
}

export interface RetroStatus {
  /** Joined today: nothing to look back on until tomorrow. */
  firstDay: boolean;
  periods: RetroPeriodStatus[];
}

const ASK =
  '제가 남겨 주신 기록을 살펴보고 잘한 점, 아쉬운 점, 다음에 해볼 것을 말해 드릴게요. 어느 기간을 돌아볼까요? 끝까지 들으면 하루 한 번 코인도 드려요!';
const ASK_FIRST_DAY =
  '반가워요! 오늘 기록을 남기면 내일부터 같이 지난 기록을 돌아볼 수 있어요. 끝까지 들으면 코인도 드려요!';
const ASK_LOCKED =
  '아직은 같이 돌아볼 기록이 모자라요. 기간마다 기록이 얼마나 모였는지 보여 드릴게요!';

/** The character's first question, depending on whether anything can be looked back on yet. */
export function askLine(status: RetroStatus | undefined) {
  if (!status || status.periods.some((item) => item.open)) return ASK;
  return status.firstDay ? ASK_FIRST_DAY : ASK_LOCKED;
}

/** What the character says when a locked period is pressed: what opens it, kindly. */
export function lockedLine({ period, recorded, need }: RetroPeriodStatus) {
  if (period === 'day')
    return '어제 남긴 기록이 없어서 아직 돌아볼 수 없어요. 오늘 하나만 남겨 주면 내일 같이 돌아봐요!';
  const days = period === 'week' ? 7 : 30;
  return `최근 ${days}일 중 ${need}일 이상 기록하면 열려요. 지금 ${recorded}일 모였으니, ${need - recorded}일만 더 모아 봐요!`;
}
