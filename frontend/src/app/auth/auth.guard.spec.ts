import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanActivateFn,
  GuardResult,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { authGuard, guestGuard, incompleteProfileGuard } from './auth.guard';

describe('page guards', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** "stays", or the address the visitor is sent to. */
  async function visit(guard: CanActivateFn, answer: object | 'server down'): Promise<string> {
    const result = TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    ) as Observable<GuardResult>;
    const outcome = firstValueFrom(result);
    const request = http.expectOne('/api/auth/me');
    if (answer === 'server down') {
      request.flush(null, { status: 502, statusText: 'Bad Gateway' });
    } else {
      request.flush(answer);
    }
    const value = await outcome;
    return value === true ? 'stays' : TestBed.inject(Router).serializeUrl(value as UrlTree);
  }

  const anonymous = { authenticated: false };
  const newcomer = { authenticated: true, user: { profile_complete: false } };
  const complete = { authenticated: true, user: { profile_complete: true } };

  it.each([
    ['login', guestGuard, anonymous, 'stays'],
    ['login', guestGuard, 'server down' as const, 'stays'],
    ['login', guestGuard, newcomer, '/welcome'],
    ['login', guestGuard, complete, '/account'],
    ['welcome', incompleteProfileGuard, anonymous, '/login'],
    ['welcome', incompleteProfileGuard, newcomer, 'stays'],
    ['welcome', incompleteProfileGuard, complete, '/account'],
    ['account', authGuard, anonymous, '/login'],
    ['account', authGuard, newcomer, '/welcome'],
    ['account', authGuard, complete, 'stays'],
  ])('%s page, case %#', async (_page, guard, answer, expected) => {
    expect(await visit(guard, answer)).toBe(expected);
  });
});
