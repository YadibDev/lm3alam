import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService, AuthUser } from './auth.service';
import { authInterceptor } from './auth.interceptor';

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;
  let router: Router;

  const user: AuthUser = {
    id: '36a75a46-6fa3-4c50-a1de-b192e5108f11',
    email: 'person@example.com',
    name: 'Google Person',
    picture: null,
    full_name: 'Fatima Zahra',
    phone: '+212612345678',
    language: 'fr',
    profile_complete: true,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => http.verify());

  async function loadAuthenticatedUser(): Promise<void> {
    const loading = firstValueFrom(auth.loadSession());
    http.expectOne('/api/auth/me').flush({ authenticated: true, user });
    await loading;
  }

  it('loads the current session from the API', async () => {
    const loading = firstValueFrom(auth.loadSession());
    const request = http.expectOne('/api/auth/me');
    expect(request.request.method).toBe('GET');
    request.flush({ authenticated: true, user });

    await expect(loading).resolves.toEqual(user);
    expect(auth.currentUser()).toEqual(user);
  });

  it('saves the profile with a CSRF token and keeps the returned user', async () => {
    await loadAuthenticatedUser();
    const profile = { full_name: 'Omar', phone: '+212612345678', language: 'ar' as const };
    const saving = firstValueFrom(auth.saveProfile(profile));
    http.expectOne('/api/auth/csrf').flush({ csrf_token: 'csrf-token' });
    const request = http.expectOne('/api/auth/profile');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(profile);
    expect(request.request.headers.get('X-CSRF-Token')).toBe('csrf-token');
    request.flush({ ...user, ...profile });

    await saving;
    expect(auth.currentUser()?.full_name).toBe('Omar');
  });

  it('returns to login when the session ended before the profile was saved', async () => {
    await loadAuthenticatedUser();
    const saving = firstValueFrom(
      auth.saveProfile({ full_name: 'Omar', phone: '+212612345678', language: 'fr' }),
    );
    http
      .expectOne('/api/auth/csrf')
      .flush({ detail: 'Not authenticated' }, { status: 401, statusText: 'Unauthorized' });

    await expect(saving).rejects.toMatchObject({ status: 401 });
    expect(auth.currentUser()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('retrieves CSRF before posting logout', async () => {
    await loadAuthenticatedUser();
    const logout = firstValueFrom(auth.logout());
    const csrfRequest = http.expectOne('/api/auth/csrf');
    expect(csrfRequest.request.method).toBe('GET');
    csrfRequest.flush({ csrf_token: 'csrf-token' });

    const logoutRequest = http.expectOne('/api/auth/logout');
    expect(logoutRequest.request.method).toBe('POST');
    expect(logoutRequest.request.headers.get('X-CSRF-Token')).toBe('csrf-token');
    logoutRequest.flush(null);

    await logout;
    expect(auth.currentUser()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('clears local auth after CSRF retrieval returns 401 without retrying', async () => {
    await loadAuthenticatedUser();
    const logout = firstValueFrom(auth.logout());
    http
      .expectOne('/api/auth/csrf')
      .flush({ detail: 'Not authenticated' }, { status: 401, statusText: 'Unauthorized' });

    await expect(logout).resolves.toBeUndefined();
    http.expectNone('/api/auth/logout');
    http.expectNone('/api/auth/csrf');
    expect(auth.currentUser()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('clears local auth after logout returns 401 without retrying', async () => {
    await loadAuthenticatedUser();
    const logout = firstValueFrom(auth.logout());
    http.expectOne('/api/auth/csrf').flush({ csrf_token: 'csrf-token' });
    http
      .expectOne('/api/auth/logout')
      .flush({ detail: 'Not authenticated' }, { status: 401, statusText: 'Unauthorized' });

    await expect(logout).resolves.toBeUndefined();
    http.expectNone('/api/auth/logout');
    http.expectNone('/api/auth/csrf');
    expect(auth.currentUser()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/login');
  });

  it('shows a 403 logout error without clearing auth or retrying', async () => {
    await loadAuthenticatedUser();
    const logout = firstValueFrom(auth.logout());
    http.expectOne('/api/auth/csrf').flush({ csrf_token: 'csrf-token' });
    http
      .expectOne('/api/auth/logout')
      .flush({ detail: 'Invalid CSRF token' }, { status: 403, statusText: 'Forbidden' });

    await expect(logout).rejects.toMatchObject({ status: 403 });
    http.expectNone('/api/auth/logout');
    expect(auth.currentUser()).toEqual(user);
    expect(auth.logoutError()).toBeTruthy();
  });

  it('adds CSRF to state-changing API requests only', () => {
    const client = TestBed.inject(HttpClient);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      client.request(method, '/api/resource').subscribe();
      if (method === 'POST') {
        http.expectOne('/api/auth/csrf').flush({ csrf_token: 'csrf-token' });
      }
      const request = http.expectOne(
        (candidate) => candidate.url === '/api/resource' && candidate.method === method,
      );
      expect(request.request.headers.get('X-CSRF-Token')).toBe('csrf-token');
      request.flush(null);
    }

    client.get('/api/resource').subscribe();
    const readRequest = http.expectOne('/api/resource');
    expect(readRequest.request.headers.has('X-CSRF-Token')).toBe(false);
    readRequest.flush(null);
  });
});
