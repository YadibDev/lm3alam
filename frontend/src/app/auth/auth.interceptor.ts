import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { switchMap } from 'rxjs';

import { AuthService } from './auth.service';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  if (
    !request.url.startsWith('/api/') ||
    !STATE_CHANGING_METHODS.has(request.method) ||
    !auth.currentUser() // no session to protect (the chat works without a login)
  ) {
    return next(request);
  }

  return auth
    .getCsrfToken()
    .pipe(switchMap((token) => next(request.clone({ setHeaders: { 'X-CSRF-Token': token } }))));
};
