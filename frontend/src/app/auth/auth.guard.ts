import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { AuthService, AuthUser } from './auth.service';
import { nextParams, safeNext } from './next';

type Visitor = 'signed out' | 'no profile yet' | 'ready';

function visitor(user: AuthUser | null): Visitor {
  if (!user) return 'signed out';
  return user.profile_complete ? 'ready' : 'no profile yet';
}

/** `redirect` says where the visitor must go instead, or null to show the page. */
function guard(
  redirect: (router: Router, who: Visitor, url: string, next: string) => UrlTree | null,
): CanActivateFn {
  return (route, state) => {
    const router = inject(Router);
    return inject(AuthService)
      .loadSession()
      .pipe(
        catchError(() => of(null)), // the server does not answer: treat as signed out
        map((user) => {
          const next = safeNext(route.queryParamMap.get('next'));
          return redirect(router, visitor(user), state.url, next) ?? true;
        }),
      );
  };
}

const to = (router: Router, page: string, next: string) =>
  router.createUrlTree([page], { queryParams: nextParams(next) });

/** The login page. */
export const guestGuard = guard((router, who, _url, next) => {
  if (who === 'signed out') return null;
  return who === 'ready' ? router.parseUrl(next) : to(router, '/welcome', next);
});

/** The profile form, shown once after the first login. */
export const incompleteProfileGuard = guard((router, who, _url, next) => {
  if (who === 'no profile yet') return null;
  return who === 'ready' ? router.parseUrl(next) : to(router, '/login', next);
});

/** Pages that need a login. */
export const authGuard = guard((router, who, url) =>
  who === 'signed out' ? to(router, '/login', url) : null,
);

/** Every other page: a signed-in user fills the profile form first. */
export const finishProfileGuard = guard((router, who, url) =>
  who === 'no profile yet' ? to(router, '/welcome', url) : null,
);
