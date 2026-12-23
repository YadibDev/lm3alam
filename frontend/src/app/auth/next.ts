/** The page to open after the login: only a path of this website, never another site (no "//evil.com"). */
export function safeNext(next: string | null | undefined): string {
  if (!next || !/^\/(?![/\\])/.test(next) || /[\u0000-\u001f]/.test(next)) return '/';
  return next;
}

/** The query parameters that carry `next` to the login page or the profile form. */
export function nextParams(next: string): { next?: string } {
  return next === '/' ? {} : { next };
}
