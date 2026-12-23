/** "06 12 34 56 78" or "+212 612345678" → "612345678". Null if not a Moroccan number. */
export function moroccanDigits(value: string): string | null {
  const compact = value.replace(/[\s.\-()]/g, '');
  return /^(?:\+212|00212|212)?0?([5-7]\d{8})$/.exec(compact)?.[1] ?? null;
}

/** "612345678" → "6 12 34 56 78", like on the design. */
export function spacedPhone(digits: string): string {
  return digits.replace(/^(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5');
}
