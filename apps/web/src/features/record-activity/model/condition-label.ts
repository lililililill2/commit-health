const BANDS = [
  { min: 80, label: '아주 좋아요' },
  { min: 60, label: '좋아요' },
  { min: 40, label: '보통이에요' },
  { min: 20, label: '조금 지쳤어요' },
  { min: 0, label: '많이 힘들어요' },
] as const;

/** A short word for a 0–100 condition score. */
export function conditionLabel(score: number): string {
  return (BANDS.find((band) => score >= band.min) ?? BANDS[BANDS.length - 1]).label;
}

/** "어제보다 5점 올랐어요" style comparison; null when yesterday has no score. */
export function conditionChange(score: number, yesterday: number | null): string | null {
  if (yesterday === null) return null;
  const diff = score - yesterday;
  if (diff === 0) return '어제와 같아요';
  return `어제보다 ${Math.abs(diff)}점 ${diff > 0 ? '올랐어요' : '내려갔어요'}`;
}
