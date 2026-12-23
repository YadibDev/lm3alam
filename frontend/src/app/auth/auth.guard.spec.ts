import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  convertToParamMap,
  CanActivateFn,
  GuardResult,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { authGuard, finishProfileGuard, guestGuard, incompleteProfileGuard } from './auth.guard';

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
  async function visit(
    guard: CanActivateFn,
    url: string,
    answer: object | 'server down',
  ): Promise<string> {
    const query = Object.fromEntries(new URL(url, 'https://localhost').searchParams);
    const result = TestBed.runInInjectionContext(() =>
      guard(
        { queryParamMap: convertToParamMap(query) } as ActivatedRouteSnapshot,
        { url } as RouterStateSnapshot,
      ),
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

  const wanted = '/new/plumber?send=1';
  const next = '?next=%2Fnew%2Fplumber%3Fsend%3D1';

  it.each([
    [guestGuard, '/login', anonymous, 'stays'],
    [guestGuard, '/login', 'server down' as const, 'stays'],
    [guestGuard, '/login', newcomer, '/welcome'],
    [guestGuard, `/login${next}`, newcomer, `/welcome${next}`],
    [guestGuard, '/login', complete, '/'],
    [guestGuard, `/login${next}`, complete, wanted],
    [guestGuard, '/login?next=//evil.com', complete, '/'],
    [incompleteProfileGuard, `/welcome${next}`, anonymous, `/login${next}`],
    [incompleteProfileGuard, `/welcome${next}`, newcomer, 'stays'],
    [incompleteProfileGuard, `/welcome${next}`, complete, wanted],
    [authGuard, '/account', anonymous, '/login?next=%2Faccount'],
    [authGuard, '/account', complete, 'stays'],
    [finishProfileGuard, wanted, anonymous, 'stays'],
    [finishProfileGuard, wanted, 'server down' as const, 'stays'],
    [finishProfileGuard, wanted, newcomer, `/welcome${next}`],
    [finishProfileGuard, wanted, complete, 'stays'],
  ])('case %#: %s on %s', async (guard, url, answer, expected) => {
    expect(await visit(guard, url, answer)).toBe(expected);
  });
});
