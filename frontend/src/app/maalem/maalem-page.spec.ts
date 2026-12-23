import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AuthService, AuthUser } from '../auth/auth.service';
import { jobChanged } from '../base/job-changes';
import { Layout } from '../base/layout';
import { setLanguage } from '../texts/texts';
import { MaalemPage } from './maalem-page';
import { MaalemStore } from './maalem-store';
import { OfferState } from './types';

const ME = {
  first_name: 'Said',
  photo_url: null,
  is_available: true,
  is_busy: false,
  available_until: '2026-12-22T20:00:00Z',
};
const offer = (id: number, state: OfferState = 'pending') => ({
  id,
  job_id: id,
  state,
  refused: state === 'rejected',
  kind: 'visit',
  amount: 50,
  parts_included: false,
  eta_minutes: 15,
  created_at: new Date().toISOString(),
});
const job = (id: number, name = 'Fuite d’eau', my_offer: object | null = null) => ({
  id,
  is_open: true,
  problem: { id: 'leak', name, name_ar: 'تسرّب الماء' },
  description: '',
  area_name: 'Hay Mohammadi',
  area_name_ar: 'الحي المحمدي',
  distance_km: 1.2,
  customer_price: 150,
  photos: 0,
  voices: 0,
  sent_at: new Date().toISOString(),
  my_offer,
  media: [],
  contact: null,
});
const page = (...offers: object[]) => ({ offers, counts: {}, next: null });

describe('The maalem side', () => {
  let view: ComponentFixture<MaalemPage>;
  const auth = { currentUser: signal<AuthUser | null>(null), getCsrfToken: () => of('token') };
  let answers: Record<string, unknown>;
  let asked: string[];
  let sent: Record<string, unknown>;

  const all = (css: string) => [...view.nativeElement.querySelectorAll(css)] as HTMLElement[];
  const text = () => view.nativeElement.textContent.replace(/\s+/g, ' ') as string;
  const button = (name: string) => {
    const found = all('button').find(
      (b) =>
        b.textContent!.trim().startsWith(name) || b.getAttribute('aria-label')?.startsWith(name),
    );
    if (!found) throw new Error(`no button "${name}"`);
    return found as HTMLButtonElement;
  };

  /** Lets the requests and what follows them end. */
  async function settle(): Promise<void> {
    for (let round = 0; round < 6; round++) {
      await new Promise((done) => setTimeout(done));
      view.detectChanges();
    }
  }

  /** The server: `answers` by path, with or without the query. A number is an error. */
  async function server(url: string, init: RequestInit): Promise<Response> {
    const path = url.replace('/api/v1', '');
    asked.push(`${init.method} ${path}`);
    if (init.body) sent[path] = JSON.parse(String(init.body));
    const answer = answers[path] ?? answers[path.split('?')[0]];
    if (typeof answer !== 'number') return Response.json(answer ?? {});
    const error = { 403: 'not_maalem', 409: 'already_applied' }[answer] ?? 'generic';
    return Response.json({ error }, { status: answer });
  }

  async function open(inputs: { tab?: string; id?: string } = {}, desktop = false): Promise<void> {
    TestBed.inject(Layout).desktop.set(desktop);
    view = TestBed.createComponent(MaalemPage);
    for (const [key, value] of Object.entries(inputs)) view.componentRef.setInput(key, value);
    view.detectChanges();
    await settle();
  }

  beforeEach(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
    setLanguage('fr');
    vi.stubGlobal('fetch', server);
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
    auth.currentUser.set({ id: 1, first_name: 'Said', profile_complete: false } as AuthUser);
    asked = [];
    sent = {};
    answers = {
      '/maalem/me': ME,
      '/maalem/jobs': [job(1), job(2, 'Robinet')],
      '/maalem/jobs/1': job(1),
      '/maalem/jobs/2': job(2, 'Robinet'),
      '/maalem/offers': page({ ...offer(2), job: job(2, 'Robinet') }),
      '/notifications': { notifications: [], unread: 0, next: null },
    };
  });

  afterEach(() => vi.unstubAllGlobals());

  it('a phone shows the list alone, a computer the first job next to it', async () => {
    await open();
    expect(all('app-job-card').length).toBe(2);
    expect(all('app-job-panel').length).toBe(0);
    expect(text()).toContain('2 travaux autour de vous');
    view.destroy();
    await open({}, true);
    expect(all('app-job-panel h2')[0].textContent).toBe('Fuite d’eau');
    expect(all('.chosen').length).toBe(1);
  });

  it('a phone shows an opened job alone', async () => {
    await open({ id: '2' });
    expect(all('app-job-card').length).toBe(0);
    expect(all('.step-title')[0].textContent).toBe('Robinet');
  });

  it('the chosen maalem sees where the job is, step by step', async () => {
    const chosen = (status: string, amount_paid: number | null = null) => ({
      ...job(8, 'Robinet', offer(8, 'accepted')),
      status,
      amount_paid,
    });
    const now = () => all('.progress .step.now')[0]?.textContent?.trim();

    answers['/maalem/jobs/8'] = chosen('assigned');
    await open({ id: '8' });
    expect(text()).toContain('Le client vous attend.');
    expect(now()).toBe('1 En route');
    expect(text()).toContain('J’arrive en 15 min');

    answers['/maalem/jobs/8'] = chosen('arrived');
    await open({ id: '8' });
    expect(text()).toContain('Vous êtes chez le client.');
    expect(now()).toBe('2 Sur place');
    expect(text()).not.toContain('J’arrive en');

    answers['/maalem/jobs/8'] = chosen('closed', 250);
    await open({ id: '8' });
    expect(text()).toContain('Travail terminé. Le client a payé 250 DH.');
    expect(all('.progress .step.done').length).toBe(4);
  });

  it('lets the maalem inspect and navigate customer photos', async () => {
    answers['/maalem/jobs/1'] = {
      ...job(1, 'Fuite d’eau', offer(1, 'accepted')),
      media: [
        { id: 11, kind: 'photo', url: '/api/v1/maalem/jobs/1/media/11' },
        { id: 12, kind: 'photo', url: '/api/v1/maalem/jobs/1/media/12' },
      ],
    };

    await open({ id: '1' });

    expect(text()).toContain('Votre offre est acceptée');
    const thumbnails = all('.photo-button');
    expect(thumbnails.length).toBe(2);
    thumbnails[1].click();
    view.detectChanges();

    const dialog = all('.photo-viewer')[0] as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(all('.viewer-header [aria-live]')[0].textContent).toBe('2 sur 2');
    button('Photo suivante').click();
    view.detectChanges();
    expect(all('.viewer-header [aria-live]')[0].textContent).toBe('1 sur 2');
    button('Fermer les photos').click();
    expect(dialog.open).toBe(false);
  });

  it('the busy action opens the accepted job in the jobs section', async () => {
    answers['/maalem/me'] = { ...ME, is_busy: true };
    answers['/maalem/offers?limit=1&state=accepted'] = page({
      ...offer(8, 'accepted'),
      job: job(8, 'Robinet'),
    });

    await open();

    const link = all('.pause a').find((item) => item.textContent?.includes('Voir le travail'));
    expect(link?.getAttribute('href')).toBe('/maalem/jobs/8');
    expect(asked).toContain('GET /maalem/offers?limit=1&state=accepted');
  });

  it('the two tabs are links, and show their own list', async () => {
    await open();
    expect(all('.tabs a').map((a) => a.getAttribute('href'))).toEqual([
      '/maalem',
      '/maalem/applications',
    ]);
    view.componentRef.setInput('tab', 'applications');
    await settle();
    expect(all('app-job-card').length).toBe(0);
    expect(text()).toContain('Votre proposition : 50 DH la visite');
    expect(all('.tabs [aria-current]')[0].textContent).toContain('Mes candidatures');
  });

  it('a filter asks the server, and says when it is empty', async () => {
    answers['/maalem/offers?limit=20&state=rejected'] = page();
    await open({ tab: 'applications' });
    button('Refusées').click();
    await settle();
    expect(asked).toContain('GET /maalem/offers?limit=20&state=rejected');
    expect(button('Refusées').getAttribute('aria-pressed')).toBe('true');
    expect(text()).toContain('Aucune candidature dans cette catégorie.');
  });

  it('keeps done offers separate from all and provides the filter in Arabic', async () => {
    await open({ tab: 'applications' });
    expect(all('.filters button').map((item) => item.textContent?.trim())).toEqual([
      'Toutes',
      'En attente',
      'Acceptées',
      'Refusées',
      'Terminées',
    ]);

    button('Terminées').click();
    await settle();
    expect(asked).toContain('GET /maalem/offers?limit=20&state=done');

    setLanguage('ar');
    view.detectChanges();
    expect(all('.filters button').map((item) => item.textContent?.trim())).toEqual([
      'الكل',
      'في الانتظار',
      'مقبولة',
      'مرفوضة',
      'المنتهية',
    ]);
  });

  it('refresh asks once however often it is pressed, then says it is done', async () => {
    await open();
    asked = [];
    answers['/maalem/jobs'] = [job(3, 'Nouveau')];
    button('Actualiser').click();
    view.detectChanges();
    expect(button('Actualiser').disabled).toBe(true);
    button('Actualiser').click();
    await settle();
    expect(asked.filter((path) => path === 'GET /maalem/jobs').length).toBe(1);
    expect(button('Actualiser').disabled).toBe(false);
    expect(all('app-job-card').length).toBe(1);
    expect(all('.toast')[0].textContent).toContain('Les offres sont à jour.');
  });

  it('a job that arrives while the list is loading is shown', async () => {
    await open();
    const store = TestBed.inject(MaalemStore);
    const first = store.refresh(); // its answer is already on the way
    await new Promise((done) => setTimeout(done));
    answers['/maalem/jobs'] = [job(3, 'Nouveau'), job(1), job(2)];
    asked = [];
    jobChanged(3);
    await first;
    await settle();
    expect(asked).toContain('GET /maalem/jobs');
    expect(all('app-job-card').length).toBe(3);
  });

  it('a failed refresh keeps the list and says so', async () => {
    await open();
    answers['/maalem/jobs'] = 500;
    button('Actualiser').click();
    await settle();
    expect(all('app-job-card').length).toBe(2);
    expect(all('.toast .failed').length).toBe(1);
  });

  it('sends the chosen offer, then shows that it waits', async () => {
    await open({ id: '1' });
    button('Accepter 150 DH').click();
    view.detectChanges();
    answers['/maalem/jobs/1/offers'] = offer(1);
    answers['/maalem/jobs/1'] = job(1, 'Fuite d’eau', offer(1));
    button('Proposer 150 DH').click();
    await settle();
    expect(sent['/maalem/jobs/1/offers']).toEqual({
      kind: 'fixed',
      amount: 150,
      parts_included: false,
      eta_minutes: 15,
    });
    expect(text()).toContain('Votre offre est envoyée');
    expect(text()).toContain('Retirer mon offre');
  });

  it('shows why the server refused an offer', async () => {
    await open({ id: '1' });
    answers['/maalem/jobs/1/offers'] = 409;
    button('Proposer la visite').click();
    await settle();
    expect(all('app-offer-form [role=alert]')[0].textContent).toContain('déjà répondu');
  });

  it('what the maalem chose stays when the job is asked again', async () => {
    await open({ id: '1' });
    button('Accepter 150 DH').click();
    button('30').click();
    view.detectChanges();
    asked = [];
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
    expect(asked).toContain('GET /maalem/jobs/1');
    expect(button('Accepter 150 DH').getAttribute('aria-pressed')).toBe('true');
    expect(button('30').getAttribute('aria-pressed')).toBe('true');
  });

  it('switched off: a pause instead of the jobs', async () => {
    answers['/maalem/me'] = { ...ME, is_available: false };
    await open();
    expect(text()).toContain('Vous êtes en pause.');
    expect(all('app-job-card').length).toBe(0);
  });

  it('no job near: says so', async () => {
    answers['/maalem/jobs'] = [];
    await open();
    expect(text()).toContain('Aucun travail près de vous');
  });

  it('a visitor signs in or registers first', async () => {
    auth.currentUser.set(null);
    await open();
    const links = all('.stranger a').map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/register?next=%2Fmaalem', '/login?next=%2Fmaalem', '/']);
    expect(asked).toEqual([]);
  });

  it('a customer becomes a maalem', async () => {
    const me = answers['/maalem/me'];
    answers['/maalem/me'] = 403;
    answers['/trades'] = {
      trades: [
        { id: 'plumber', name: 'Plombier', name_ar: 'سبّاك', is_open: true },
        { id: 'mechanic', name: 'Mécanicien', name_ar: 'ميكانيكي', is_open: false },
      ],
    };
    answers['/places'] = {
      cities: [{ name: 'Khouribga', name_ar: 'خريبكة', lat: 32.88, lng: -6.9 }],
      outline: [],
    };
    await open();
    expect(all('.trade').length).toBe(1); // only the open trades

    const submit = all('app-become-maalem [type="submit"]')[0];
    submit.click();
    await settle();
    expect(all('[role="alert"]')[0].textContent).toContain('au moins un métier');
    all('.trade input')[0].click();
    submit.click();
    await settle();
    expect(all('[role="alert"]')[0].textContent).toContain('votre ville');
    expect(asked).not.toContain('POST /maalem/register');

    const town = all('#town')[0] as HTMLSelectElement;
    town.value = 'Khouribga';
    town.dispatchEvent(new Event('change'));
    answers['/maalem/me'] = me;
    submit.click();
    await settle();
    expect(sent['/maalem/register']).toEqual({ trades: ['plumber'], lat: 32.88, lng: -6.9 });
    expect(all('app-become-maalem').length).toBe(0);
    expect(all('app-job-card').length).toBe(2);
  });

  it('is in Arabic on the Arabic site', async () => {
    setLanguage('ar');
    await open();
    expect(text()).toContain('عملان بالقرب منك');
    expect(text()).toContain('تسرّب الماء');
    setLanguage('fr');
  });
});
