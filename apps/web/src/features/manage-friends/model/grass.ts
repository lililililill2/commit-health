/** Grass shade 0–4 for how many of the six daily records were made that day. */
export function grassLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (!(count > 0)) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 5) return 3;
  return 4;
}

export const GRASS_COLORS = ['#eef3f5', '#cdeaf0', '#97dce7', '#5aa6cc', '#397ea9'] as const;
