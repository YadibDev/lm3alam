// Numbers, times and dates, always in Morocco time.

const ZONE = 'Africa/Casablanca';

const clock = new Intl.DateTimeFormat('fr-FR', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: ZONE,
});
const dates = (locale: string) =>
  new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: ZONE });
let shortDate = dates('fr-FR');

/**
 * Months follow the language of the pages ("12 déc.", "12 دجنبر"). Numbers and
 * hours stay the same in both languages: Latin digits, like in Morocco.
 * Called by texts/texts.ts.
 */
export function setFormatLanguage(language: 'fr' | 'ar'): void {
  shortDate = dates(language === 'ar' ? 'ar-MA' : 'fr-FR');
}

const oneDecimal = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const whole = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/** 1000 → "1 000" (with a thin space, like French prices). */
export function amount(value: number): string {
  return whole.format(value);
}

/** 4.9 → "4,9" */
export function rating(value: number | null): string {
  return value === null ? '' : oneDecimal.format(value);
}

/** "14:30" in Morocco time. */
export function timeOfDay(iso: string | Date): string {
  return clock.format(typeof iso === 'string' ? new Date(iso) : iso);
}

/** "12 déc." or "12 دجنبر" */
export function dayAndMonth(iso: string): string {
  return shortDate.format(new Date(iso));
}

/**
 * The difference between the server clock and this phone's clock, so a wrong
 * phone clock does not change the minutes left.
 */
export function clockOffset(serverTime: string): number {
  return new Date(serverTime).getTime() - Date.now();
}

/** Whole minutes from now (server clock) until `iso`, never below 0. */
export function minutesUntil(iso: string, offset: number, now = Date.now()): number {
  const ms = new Date(iso).getTime() - (now + offset);
  return Math.max(0, Math.ceil(ms / 60000));
}

/** Whole minutes from `iso` until now (server clock), never below 0. */
export function minutesSince(iso: string, offset: number, now = Date.now()): number {
  const ms = now + offset - new Date(iso).getTime();
  return Math.max(0, Math.floor(ms / 60000));
}

/** "+212661234567" → "+212 6 61 23 45 67" (other numbers stay as they are). */
export function phoneNumber(phone: string): string {
  const match = /^\+212(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(phone.replace(/\s/g, ''));
  return match ? `+212 ${match.slice(1).join(' ')}` : phone;
}
