import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { AuthService, AuthUser } from '../auth/auth.service';
import { Api } from '../base/api';
import { onJobChanged } from '../base/job-changes';
import { setLanguage } from '../texts/texts';
import { Bell, notificationPageSize } from './bell';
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
  beat?: () => void;
  constructor(readonly url: string) {
    FakeSource.last = this;
    FakeSource.opened++;
  }
  addEventListener(_kind: 'beat', heard: () => void): void {
    this.beat = heard;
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
      const request = new URL(url, 'https://localhost');
      if (request.pathname.endsWith('/notifications')) {
        const before = Number(request.searchParams.get('before')) || Infinity;
        const limit = Number(request.searchParams.get('limit')) || 20;
        const matching = list.filter((item) => item.id < before).sort((a, b) => b.id - a.id);
        const notifications = matching.slice(0, limit);
        const next = matching.length > limit ? (notifications.at(-1)?.id ?? null) : null;
        return Response.json({ notifications, unread, next });
      }
      return Response.json([]);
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

  it('paginates notifications using a viewport-sized page', async () => {
    expect(notificationPageSize(390, 844)).toBe(6);
    expect(notificationPageSize(820, 1024)).toBe(8);
    expect(notificationPageSize(1440, 900)).toBe(10);

    list = Array.from({ length: 14 }, (_, index) => notice(14 - index, 'job_new'));
    const bell = TestBed.createComponent(Bell);
    bell.detectChanges();
    const all = (css: string) =>
      [...bell.nativeElement.querySelectorAll(css)] as HTMLButtonElement[];
    all('.tool')[0].click();
    await settle();

    const limit = notificationPageSize(window.innerWidth, window.innerHeight);
    expect(asked).toContain(`GET /notifications?limit=${limit}`);
    expect(all('.notice').length).toBe(limit);

    all('.pagination button')[1].click();
    await settle();
    expect(TestBed.inject(Notices).page()).toBe(2);
    expect(all('.notice').length).toBe(Math.min(limit, 14 - limit));
    expect(asked).toContain(`GET /notifications?limit=${limit}&before=${15 - limit}`);

    all('.pagination button')[0].click();
    await settle();
    expect(TestBed.inject(Notices).page()).toBe(1);
    expect(all('.notice').length).toBe(limit);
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

  it('notices a connection that went silent, and says so at once', async () => {
    await connect();
    vi.useFakeTimers();
    try {
      FakeSource.last.beat!();
      vi.advanceTimersByTime(10_000);
      FakeSource.last.beat!(); // the server is still there
      vi.advanceTimersByTime(10_000);
      expect(FakeSource.opened).toBe(1);
      vi.stubGlobal('fetch', async () => {
        throw new TypeError('no network');
      });
      const silent = FakeSource.last;
      vi.advanceTimersByTime(3_000);
      expect(silent.close).toHaveBeenCalled();
      expect(FakeSource.opened).toBe(2); // tries again
      await vi.advanceTimersByTimeAsync(10);
      expect(TestBed.inject(Api).online()).toBe(false); // the red bar
    } finally {
      vi.useRealTimers();
    }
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
