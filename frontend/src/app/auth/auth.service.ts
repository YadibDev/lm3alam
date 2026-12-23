import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  catchError,
  finalize,
  map,
  Observable,
  of,
  shareReplay,
  switchMap,
  tap,
  throwError,
} from 'rxjs';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  picture: string | null;
  full_name: string | null;
  phone: string | null;
  language: Language;
  profile_complete: boolean;
}

export type Language = 'fr' | 'ar';

export interface ProfileUpdate {
  full_name: string;
  phone: string;
  language: Language;
}

type AuthSessionResponse = { authenticated: false } | { authenticated: true; user: AuthUser };

interface CsrfResponse {
  csrf_token: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly userState = signal<AuthUser | null>(null);
  private readonly sessionLoaded = signal(false);
  private readonly logoutErrorState = signal<string | null>(null);
  private csrfTokenValue: string | null = null;
  private sessionRequest: Observable<AuthUser | null> | null = null;
  private csrfRequest: Observable<string> | null = null;

  readonly currentUser = this.userState.asReadonly();
  readonly logoutError = this.logoutErrorState.asReadonly();

  loadSession(): Observable<AuthUser | null> {
    if (this.sessionLoaded()) {
      return of(this.currentUser());
    }
    if (this.sessionRequest) {
      return this.sessionRequest;
    }

    let request: Observable<AuthUser | null>;
    request = this.http.get<AuthSessionResponse>('/api/auth/me').pipe(
      map((response) => (response.authenticated ? response.user : null)),
      tap((user) => {
        this.userState.set(user);
        this.sessionLoaded.set(true);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
      finalize(() => {
        if (this.sessionRequest === request) {
          this.sessionRequest = null;
        }
      }),
    );
    this.sessionRequest = request;
    return request;
  }

  getCsrfToken(): Observable<string> {
    if (this.csrfTokenValue) {
      return of(this.csrfTokenValue);
    }
    if (this.csrfRequest) {
      return this.csrfRequest;
    }

    let request: Observable<string>;
    request = this.http.get<CsrfResponse>('/api/auth/csrf').pipe(
      map((response) => response.csrf_token),
      tap((token) => {
        this.csrfTokenValue = token;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
      finalize(() => {
        if (this.csrfRequest === request) {
          this.csrfRequest = null;
        }
      }),
    );
    this.csrfRequest = request;
    return request;
  }

  /** The CSRF token is added by the interceptor. */
  saveProfile(profile: ProfileUpdate): Observable<AuthUser> {
    return this.http.put<AuthUser>('/api/auth/profile', profile).pipe(
      tap((user) => this.userState.set(user)),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401) {
          this.finishLogout();
        }
        return throwError(() => error);
      }),
    );
  }

  logout(): Observable<void> {
    this.logoutErrorState.set(null);
    return this.getCsrfToken().pipe(
      switchMap((token) =>
        this.http.post<void>(
          '/api/auth/logout',
          {},
          {
            headers: { 'X-CSRF-Token': token },
          },
        ),
      ),
      tap(() => this.finishLogout()),
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401) {
          this.finishLogout();
          return of(undefined);
        }
        this.logoutErrorState.set(
          error instanceof HttpErrorResponse && error.status === 403
            ? 'Votre session n’a pas pu être fermée. Réessayez.'
            : 'La déconnexion a échoué. Réessayez.',
        );
        return throwError(() => error);
      }),
    );
  }

  private finishLogout(): void {
    this.userState.set(null);
    this.sessionLoaded.set(true);
    this.csrfTokenValue = null;
    void this.router.navigateByUrl('/login');
  }
}
