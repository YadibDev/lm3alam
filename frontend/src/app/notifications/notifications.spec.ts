import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { AuthService, AuthUser } from '../auth/auth.service';
import { onJobChanged } from '../base/job-changes';
import { setLanguage } from '../texts/texts';
import { Bell } from './bell';
import { Live } from './live';
import { Notices } from './notices';

const notice = (id: number, kind: string, is_read = false) => ({
  id,
  kind,
  is_read,
  created_at: new Date().toISOString(),
  offer_id: null,
  job: {
    id: id * 10,
    problem: { name: 'Fuite d’eau', name_ar: 'تسرّب الماء' },
    area_name: 'Agadir',
    area_name_ar: 'أكادير',
  },
});

class FakeSource {
  static readonly CLOSED = 2;
  static last: FakeSource;
  static opened = 0;
  readyState = 1;
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onerror?: () => void;
  close = vi.fn();
  constructor(readonly url: string) {
    FakeSource.last = this;
    FakeSource.opened++;
  }
  say = (job: number, news: boolean) => this.onmessage?.({ data: JSON.stringify({ job, news }) });
}

describe('Notifications', () => {
  const user = signal<AuthUser | null>(null);
  let list: ReturnType<typeof notice>[];
  let asked: string[];
  let shown: { title: string; options: NotificationOptions; onclick?: () => void }[];
  let hidden: boolean;
  const settle = async () => {
    for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done));
    TestBed.tick();
  };

  beforeEach(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
    setLanguage('fr');
    [list, asked, shown, hidden] = [[], [], [], false];
    FakeSource.opened = 0;
    class FakeNotification {
      static permission = 'granted';
      onclick?: () => void;
      close = () => undefined;
      constructor(
        readonly title: string,
        readonly options: NotificationOptions,
      ) {
        shown.push(this);
      }
    }
    vi.stubGlobal('Notification', FakeNotification);
    vi.stubGlobal('EventSource', FakeSource);
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      asked.push(`${init.method} ${url.replace('/api/v1', '')}`);
      const unread = list.filter((n) => !n.is_read).length;
      return Response.json(
        url.endsWith('/notifications') ? { notifications: list, unread, next: null } : [],
      );
    });
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() =>
      hidden ? 'hidden' : 'visible',
    );
    user.set({ id: 1, first_name: 'Fatima' } as AuthUser);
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

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function connect(): Promise<void> {
    TestBed.inject(Live);
    TestBed.tick();
    FakeSource.last.onopen!();
    await settle();
  }

  it('the bell shows the dot, the list, and opens what a notification is about', async () => {
    list = [notice(2, 'offer_new'), notice(1, 'job_new', true)];
    await TestBed.inject(Notices).load();
    const bell = TestBed.createComponent(Bell);
    bell.detectChanges();
    const all = (css: string) =>
      [...bell.nativeElement.querySelectorAll(css)] as HTMLButtonElement[];
    expect(all('.dot').length).toBe(1);
    all('.tool')[0].click();
    await settle();
    expect(all('.notice.new').length).toBe(1);
    expect(all('.notice')[0].textContent).toContain('Vous avez une nouvelle offre');
    all('.notice')[0].click();
    await settle();
    expect(asked).toContain('POST /notifications/2/read');
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/jobs/20/offers');
    all('.all')[0].click();
    await settle();
    expect(asked).toContain('POST /notifications/read-all');
  });

  it('a live message reaches the page of this job and the bell', async () => {
    await connect();
    const changed = vi.fn();
    const stop = onJobChanged(7, changed);
    FakeSource.last.say(8, false);
    expect(changed).not.toHaveBeenCalled();
    list = [notice(1, 'price_new')];
    FakeSource.last.say(7, true);
    await settle();
    expect(changed).toHaveBeenCalledOnce();
    expect(TestBed.inject(Notices).unread()).toBe(1);
    stop();
  });

  it('shows a system notification only for what is new, and only outside the page', async () => {
    list = [notice(1, 'job_new')];
    await connect();
    list = [notice(2, 'offer_accepted'), ...list];
    FakeSource.last.say(20, true); // the page is visible: the bell is enough
    await settle();
    expect(shown).toEqual([]);

    hidden = true;
    list = [notice(3, 'maalem_arrived'), ...list];
    FakeSource.last.say(30, true);
    await settle();
    expect(shown.map((n) => [n.title, n.options.body, n.options.tag])).toEqual([
      ['Le maalem est arrivé', 'Fuite d’eau, Agadir', 'maalem-3'],
    ]);
    shown[0].onclick!();
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/jobs/30');
  });

  it('stops at the sign-out, and forgets the notifications', async () => {
    list = [notice(1, 'job_new')];
    await connect();
    const source = FakeSource.last;
    user.set(null);
    TestBed.tick();
    expect(source.close).toHaveBeenCalled();
    expect(TestBed.inject(Notices).list()).toBeNull();
    expect(FakeSource.opened).toBe(1);
  });
});
