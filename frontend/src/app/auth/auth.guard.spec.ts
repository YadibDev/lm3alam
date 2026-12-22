import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  GuardResult,
  provideRouter,
  Router,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { authGuard } from './auth.guard';

describe('authGuard', () => {
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => http.verify());

  function resolveGuard(): Promise<GuardResult> {
    const result = TestBed.runInInjectionContext(() =>
      authGuard({} as ActivatedRouteSnapshot, { url: '/account' } as RouterStateSnapshot),
    );
    if (!(result instanceof Observable)) {
      throw new Error('authGuard should resolve session state asynchronously');
    }
    return firstValueFrom(result);
  }

  it('allows an account visit after an authenticated session loads', async () => {
    const result = resolveGuard();
    http.expectOne('/api/auth/me').flush({
      authenticated: true,
      user: {
        id: '36a75a46-6fa3-4c50-a1de-b192e5108f11',
        email: 'person@example.com',
        name: 'Google Person',
        picture: null,
      },
    });

    await expect(result).resolves.toBe(true);
  });

  it('redirects an anonymous account visit to login', async () => {
    const result = resolveGuard();
    http.expectOne('/api/auth/me').flush({ authenticated: false });

    const guardResult = await result;
    expect(guardResult).toBeInstanceOf(UrlTree);
    if (guardResult instanceof UrlTree) {
      expect(router.serializeUrl(guardResult)).toBe('/login');
    }
  });
});
