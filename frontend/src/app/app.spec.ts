import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { EMPTY, of, throwError } from 'rxjs';
import { AuthService, AuthUser } from './auth/auth.service';
import { Account } from './pages/account/account';
import { Login } from './pages/login/login';
import { Welcome } from './pages/welcome/welcome';
import { language, setLanguage } from './texts/texts';

describe('authentication views', () => {
  const user: AuthUser = {
    id: 7,
    email: 'person@example.com',
    full_name: 'Fatima Zahra',
    first_name: 'Fatima',
    photo_url: null,
    phone: '+212612345678',
    language: 'fr',
    profile_complete: true,
  };
  const newcomer: AuthUser = {
    ...user,
    full_name: 'Google Person',
    phone: null,
    profile_complete: false,
  };
  const auth = {
    currentUser: signal<AuthUser | null>(null),
    logoutFailed: signal(false),
    forget: vi.fn(),
    logout: vi.fn(() => EMPTY),
    saveProfile: vi.fn(),
    signIn: vi.fn(),
    loadSession: vi.fn(() => of(null)),
  };

  beforeEach(() => {
    auth.currentUser.set(null);
    auth.logoutFailed.set(false);
    localStorage.clear();
    setLanguage('fr');
    auth.logout.mockClear();
    auth.saveProfile.mockReset().mockReturnValue(of(user));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
  });

  it('links the login page to the backend Google login endpoint', () => {
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('a.google');
    expect(link.getAttribute('href')).toMatch(/^\/api\/auth\/google\/login\??$/);
    expect(link.textContent).toContain('Continuer avec Google');
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });

  it('takes the page the visitor wanted along to Google', () => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: {
        snapshot: { queryParamMap: convertToParamMap({ next: '/new/plumber?step=2&send=1' }) },
      },
    });
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('a.google').getAttribute('href');
    const next = new URL(link, 'https://localhost').searchParams.get('next');
    expect(next).toBe('/new/plumber?step=2&send=1');
  });

  it.each(['email_conflict', 'identity', 'oauth'])('explains the %s login error', (error) => {
    TestBed.overrideProvider(ActivatedRoute, {
      useValue: { snapshot: { queryParamMap: convertToParamMap({ error }) } },
    });
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Google');
  });

  describe('email and password', () => {
    let fixture: ComponentFixture<Login>;
    const find = <T extends HTMLElement>(css: string) =>
      fixture.nativeElement.querySelector(css) as T;

    async function send(register: boolean, email: string, password: string): Promise<void> {
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      fixture = TestBed.createComponent(Login);
      fixture.componentRef.setInput('register', register);
      fixture.detectChanges();
      for (const [id, value] of Object.entries({ email, password })) {
        find<HTMLInputElement>(`#${id}`).value = value;
        find(`#${id}`).dispatchEvent(new Event('input'));
      }
      find('button[type="submit"]').click();
      await fixture.whenStable();
      fixture.detectChanges();
    }

    beforeEach(() => auth.signIn.mockReset().mockReturnValue(of(user)));

    it('signs in, then opens the page', async () => {
      await send(false, ' a@b.ma ', 'secret');
      expect(auth.signIn).toHaveBeenCalledWith('login', 'a@b.ma', 'secret');
      expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/', { replaceUrl: true });
    });

    it('registers only with an email and 8 characters', async () => {
      await send(true, 'a@b', 'secret');
      expect(auth.signIn).not.toHaveBeenCalled();
      expect(find('#email-error')).not.toBeNull();
      expect(find('#password-help').className).toBe('field-error');
      await send(true, 'a@b.ma', 'secret-1');
      expect(auth.signIn).toHaveBeenCalledWith('register', 'a@b.ma', 'secret-1');
    });

    it.each([
      [401, 'incorrect'],
      [409, 'déjà un compte'],
      [429, 'Trop d’essais'],
      [500, 'Réessayez'],
    ])('explains the answer %i', async (status, words) => {
      auth.signIn.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
      await send(false, 'a@b.ma', 'secret');
      expect(find('form [role="alert"]').textContent).toContain(words);
      expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
      expect(find<HTMLButtonElement>('button[type="submit"]').disabled).toBe(false);
    });
  });

  it('shows the profile and the logout action on the account page', () => {
    auth.currentUser.set(user);
    const fixture = TestBed.createComponent(Account);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Fatima Zahra');
    expect(text).toContain('+212 6 12 34 56 78');
    const settings = fixture.nativeElement.querySelectorAll('.setting');
    settings[settings.length - 1].click();
    expect(auth.logout).toHaveBeenCalledOnce();
  });

  describe('profile form', () => {
    let fixture: ComponentFixture<Welcome>;
    let page: HTMLElement;

    beforeEach(() => {
      auth.currentUser.set(newcomer);
      vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      fixture = TestBed.createComponent(Welcome);
      fixture.detectChanges();
      page = fixture.nativeElement;
    });

    function type(id: string, value: string): void {
      const input = page.querySelector<HTMLInputElement>(`#${id}`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new Event('blur'));
    }

    function submit(): void {
      page.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
      fixture.detectChanges();
    }

    it('starts with the Google name and saves the profile', () => {
      expect(page.querySelector<HTMLInputElement>('#full-name')!.value).toBe('Google Person');
      type('phone', '0612345678');
      expect(page.querySelector<HTMLInputElement>('#phone')!.value).toBe('6 12 34 56 78');
      page.querySelector<HTMLElement>('.languages [lang="ar"]')!.click();
      submit();

      expect(auth.saveProfile).toHaveBeenCalledWith({
        full_name: 'Google Person',
        phone: '+212612345678',
        language: 'ar',
      });
      expect(language()).toBe('ar'); // the page follows at once
      expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/', { replaceUrl: true });
    });

    it('points at the missing fields instead of saving', () => {
      type('full-name', ' ');
      submit();

      expect(auth.saveProfile).not.toHaveBeenCalled();
      expect(page.querySelector('#full-name-error')).not.toBeNull();
      expect(page.querySelector('#phone-error')).not.toBeNull();
    });

    it('lets the user try again when saving fails', () => {
      auth.saveProfile.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 500, statusText: 'Server Error' })),
      );
      type('phone', '612345678');
      submit();

      expect(page.querySelector('[role="alert"]')!.textContent).toContain('Réessayez');
      expect(page.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
    });
  });
});
