import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, finalize, map, Observable, of, shareReplay, tap, throwError } from 'rxjs';

import { Language } from '../texts/texts';

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  first_name: string;
  photo_url: string | null;
  phone: string | null;
  language: Language;
  profile_complete: boolean;
}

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
  private readonly userState = signal<AuthUser | null>(null);
  private readonly sessionLoaded = signal(false);
  private readonly logoutFailedState = signal(false);
  private csrfTokenValue: string | null = null;
  private sessionRequest: Observable<AuthUser | null> | null = null;
  private csrfRequest: Observable<string> | null = null;

  readonly currentUser = this.userState.asReadonly();
  readonly logoutFailed = this.logoutFailedState.asReadonly();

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

  /** With an email and a password. `register` makes the account first. */
  signIn(how: 'login' | 'register', email: string, password: string): Observable<AuthUser> {
    return this.http.post<AuthUser>(`/api/auth/${how}`, { email, password }).pipe(
      tap((user) => {
        this.forgetCsrfToken();
        this.userState.set(user);
        this.sessionLoaded.set(true);
      }),
    );
  }

  /** The interceptor adds the CSRF token to this and to every other change. */
  saveProfile(profile: ProfileUpdate): Observable<AuthUser> {
    return this.http
      .put<AuthUser>('/api/auth/profile', profile)
      .pipe(tap((user) => this.userState.set(user)));
  }

  /** Works too when the session had already ended on the server. */
  logout(): Observable<void> {
    this.logoutFailedState.set(false);
    return this.http.post<void>('/api/auth/logout', {}).pipe(
      catchError((error: unknown) => {
        if (error instanceof HttpErrorResponse && error.status === 401) return of(undefined);
        this.forgetCsrfToken();
        this.logoutFailedState.set(true);
        return throwError(() => error);
      }),
      tap(() => this.forget()),
    );
  }

  /** The session is over: nobody is signed in in this page any more. */
  forget(): void {
    this.userState.set(null);
    this.sessionLoaded.set(true);
    this.forgetCsrfToken();
  }

  /** The server refused the token: the next change asks for a new one. */
  forgetCsrfToken(): void {
    this.csrfTokenValue = null;
  }
}
