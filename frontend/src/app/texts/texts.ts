// The language of the pages (French or Arabic) and its texts. Pages read `texts`,
// never fr.ts or ar.ts: reading it in a template follows the language at once.
import { signal } from '@angular/core';

import { setFormatLanguage } from '../base/format';
import { ar, arWords } from './ar';
import { fr, frWords } from './fr';

export type Language = 'fr' | 'ar';

/** The shape of fr.ts with plain strings, so ar.ts can have its own words. */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => Widen<R>
    : T extends readonly string[]
      ? readonly string[]
      : { readonly [K in keyof T]: Widen<T[K]> };

export type Texts = Widen<typeof fr>;

/** Words that change with a number or a problem, in each language. */
export interface Words {
  /** "plombier" / "plombiers", "سبّاك": the worker of a trade, without the number. */
  workers(tradeId: string, n: number): string;
  /** "une fuite", for "Prix habituel pour une fuite"; null when there is no short word. */
  problemA(problemId: string): string | null;
  /** "votre fuite d’eau", for "3 offres pour votre fuite d’eau". */
  problemYour(problemId: string): string;
}

/** Each language in its own words, for the language buttons. */
export const LANGUAGE_NAMES: Record<Language, string> = { fr: 'Français', ar: 'العربية' };

const KEY = 'maalem.lang';
const TEXTS: Record<Language, Texts> = { fr, ar };
const WORDS: Record<Language, Words> = { fr: frWords, ar: arWords };

function saved(): Language {
  try {
    return localStorage.getItem(KEY) === 'ar' ? 'ar' : 'fr';
  } catch {
    return 'fr';
  }
}

/** The language of the pages. French until the user chooses Arabic. */
export const language = signal<Language>(saved());

/** Sets `<html lang dir>`, so the whole page turns right-to-left in Arabic. */
function showLanguage(next: Language): void {
  setFormatLanguage(next);
  if (typeof document === 'undefined') return;
  document.documentElement.lang = next;
  document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
}
showLanguage(language());

/** false on a new browser: the language of the account is used after the login. */
export function hasChosenLanguage(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

/** Kept in this browser, and in `users.language` of a signed-in user (base/session.ts). */
export function setLanguage(next: Language): void {
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // private mode: the choice lasts until the page is closed
  }
  showLanguage(next);
  language.set(next);
}

/** The texts in the chosen language: `texts.home.title`. */
export const texts = {} as Texts;
for (const key of Object.keys(fr) as (keyof Texts)[]) {
  Object.defineProperty(texts, key, { enumerable: true, get: () => TEXTS[language()][key] });
}

/** The sentence for an error code of the server. */
export function errorText(code: string): string {
  const errors = texts.errors as Readonly<Record<string, string>>;
  return errors[code] ?? texts.errors.generic;
}

export function workers(tradeId: string, n: number): string {
  return WORDS[language()].workers(tradeId, n);
}

export function problemA(problemId: string): string | null {
  return WORDS[language()].problemA(problemId);
}

export function problemYour(problemId: string): string {
  return WORDS[language()].problemYour(problemId);
}

/** The name of a trade, a problem or a town in the chosen language. */
export function nameOf(item: { name: string; name_ar?: string | null }): string {
  return (language() === 'ar' && item.name_ar) || item.name;
}

/** The town of a job or a maalem in the chosen language. */
export function areaOf(item: { area_name: string; area_name_ar?: string | null }): string {
  return (language() === 'ar' && item.area_name_ar) || item.area_name;
}
