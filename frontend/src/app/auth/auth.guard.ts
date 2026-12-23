import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { AuthService, AuthUser } from './auth.service';

/** The one page a visitor belongs on: sign in, then fill the profile, then the account. */
function homeOf(user: AuthUser | null): string {
  if (!user) return '/login';
  return user.profile_complete ? '/account' : '/welcome';
}

function onlyFor(page: string): CanActivateFn {
  return () => {
    const router = inject(Router);
    return inject(AuthService)
      .loadSession()
      .pipe(
        catchError(() => of(null)), // the server does not answer: treat as signed out
        map((user) => {
          const home = homeOf(user);
          return home === page || router.createUrlTree([home]);
        }),
      );
  };
}

export const guestGuard = onlyFor('/login');
export const incompleteProfileGuard = onlyFor('/welcome');
export const authGuard = onlyFor('/account');
