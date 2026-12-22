import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EMPTY, of } from 'rxjs';
import { AuthService, AuthUser } from './auth/auth.service';
import { Account } from './pages/account/account';
import { Login } from './pages/login/login';
import { App } from './app';

describe('authentication views', () => {
  const user: AuthUser = {
    id: '36a75a46-6fa3-4c50-a1de-b192e5108f11',
    email: 'person@example.com',
    name: 'Google Person',
    picture: null,
  };
  const auth = {
    currentUser: signal<AuthUser | null>(null),
    logoutError: signal<string | null>(null),
    loadSession: vi.fn(() => of(null)),
    logout: vi.fn(() => EMPTY),
  };

  beforeEach(() => {
    auth.currentUser.set(null);
    auth.logoutError.set(null);
    auth.loadSession.mockClear();
    auth.logout.mockClear();
    TestBed.configureTestingModule({
      imports: [Account, App, Login],
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
  });

  it('links the login page to the backend Google login endpoint', () => {
    const fixture: ComponentFixture<Login> = TestBed.createComponent(Login);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('a')?.getAttribute('href')).toBe(
      '/api/auth/google/login',
    );
  });

  it('renders the authenticated user and logout action on the account page', () => {
    auth.currentUser.set(user);
    const fixture = TestBed.createComponent(Account);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(user.name);
    expect(fixture.nativeElement.textContent).toContain(user.email);
    const logoutButton: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(logoutButton.textContent).toContain('Log out');
    logoutButton.click();
    expect(auth.logout).toHaveBeenCalledOnce();
  });

  it('shows sign-in or account navigation based on auth state', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[href="/login"]')?.textContent).toContain(
      'Sign in',
    );

    auth.currentUser.set(user);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[href="/account"]')?.textContent).toContain(
      'Account',
    );
  });

  it('loads the existing session when the app shell starts', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    expect(auth.loadSession).toHaveBeenCalledOnce();
  });
});
