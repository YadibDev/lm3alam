import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { AuthService } from '../auth/auth.service';

/** `/`: the landing page is for visitors; someone signed in goes straight to the home page. */
export const visitorGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(AuthService)
    .loadSession()
    .pipe(
      catchError(() => of(null)), // the server does not answer: show the landing page
      map((user) => (user ? router.parseUrl('/home') : true)),
    );
};
