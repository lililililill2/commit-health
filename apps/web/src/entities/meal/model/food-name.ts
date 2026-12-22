/** Spacing and case do not make a different food. */
export function normalizeFoodName(name: string) {
  return name.normalize('NFKC').toLowerCase().replace(/\s/gu, '');
}
