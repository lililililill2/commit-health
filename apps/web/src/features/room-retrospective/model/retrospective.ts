/** Periods the character can look back over, as the server names them. */
export const RETRO_PERIODS = [
  { period: 'day', label: '지난 하루', range: '어제' },
  { period: 'week', label: '지난 일주일', range: '최근 7일' },
  { period: 'month', label: '지난 한 달', range: '최근 30일' },
] as const;
export type RetroPeriod = (typeof RETRO_PERIODS)[number]['period'];
