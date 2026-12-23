import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { AuthService, AuthUser } from '../auth/auth.service';
import { setLanguage } from '../texts/texts';
import { EarningsPage } from './earnings-page';
import { dayLabel } from './words';

const job = (id: number, changes = {}) => ({
  id,
  trade_id: 'plumber',
  problem: { name: 'Fuite d’eau', name_ar: 'تسرّب الماء' },
  visit_only: false,
  customer: 'Fatima',
  closed_at: new Date().toISOString(),
  stars: 5,
  amount: 250,
  ...changes,
});
const earnings = (jobs: object[], next: number | null = null) => ({
  week: 1240,
  rating: 4.8,
  ratings_count: 41,
  cancellations: 0,
  jobs,
  next,
});

describe('Gains', () => {
  let view: ComponentFixture<EarningsPage>;
  let answers: Record<string, unknown>;
  const user = signal<AuthUser | null>(null);
  const text = () => view.nativeElement.textContent.replace(/\s+/g, ' ') as string;
  const all = (css: string) => [...view.nativeElement.querySelectorAll(css)] as HTMLElement[];

  async function settle(): Promise<void> {
    for (let round = 0; round < 6; round++) {
      await new Promise((done) => setTimeout(done));
      view.detectChanges();
    }
  }

  async function open(): Promise<void> {
    view = TestBed.createComponent(EarningsPage);
    view.detectChanges();
    await settle();
  }

  beforeEach(() => {
    setLanguage('fr');
    user.set({ id: 1, first_name: 'Said' } as AuthUser);
    answers = {
      '/maalem/me': { first_name: 'Said', photo_url: null, is_available: false },
      '/maalem/earnings?limit=20': earnings([job(1), job(2, { visit_only: true, stars: null })], 9),
      '/maalem/earnings?before=9': earnings([job(2), job(3)]),
    };
    vi.stubGlobal('fetch', async (url: string) => {
      const answer = answers[url.replace('/api/v1', '')];
      return typeof answer === 'string'
        ? Response.json({ error: answer }, { status: 403 })
        : Response.json(answer);
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: { currentUser: user, getCsrfToken: () => of('token') },
        },
      ],
    });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('shows the money, the rating and the jobs, inside the maalem side', async () => {
    await open();
    expect(all('[aria-current="page"]')[0].textContent).toContain('Gains');
    expect(all('[role="switch"]').length).toBe(0);
    expect(text()).toMatch(/1\s240 DH/);
    expect(text()).toContain('note sur 41 avis');
    expect(all('li').length).toBe(2);
    expect(all('li')[0].textContent).toContain('Aujourd’hui');
    expect(all('li')[1].textContent).toContain('Visite seulement');

    all('main button')[0].click();
    await settle();
    expect(all('li').length).toBe(3); // the job that was there already is not repeated
    expect(all('main button').length).toBe(0);
  });

  it('says what comes here when there is no job yet', async () => {
    answers['/maalem/earnings?limit=20'] = { ...earnings([]), week: 0, rating: null };
    await open();
    expect(all('.slot').length).toBe(1);
  });

  it('a customer and a visitor go to the page to become a maalem', async () => {
    const to = TestBed.inject(Router).navigateByUrl;
    answers['/maalem/me'] = 'not_maalem';
    await open();
    expect(to).toHaveBeenLastCalledWith('/maalem', { replaceUrl: true });
    user.set(null);
    await open();
    expect(to).toHaveBeenCalledTimes(2);
  });

  it('names the days in Morocco', () => {
    const now = Date.parse('2026-12-23T12:00:00Z'); // a Wednesday
    const label = (iso: string) => dayLabel(iso, now);
    expect(label('2026-12-23T09:00:00Z')).toBe('Aujourd’hui');
    expect(label('2026-12-22T09:00:00Z')).toBe('Hier');
    expect(label('2026-12-21T09:00:00Z')).toBe('Lundi');
    expect(label('2026-12-16T09:00:00Z')).toBe('16 déc.');
  });
});
