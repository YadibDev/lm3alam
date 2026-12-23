import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';

import { Api } from '../base/api';
import { oneAtATime } from '../base/job-changes';
import { areaOf, language, nameOf, texts } from '../texts/texts';
import { Notice, NoticesPage } from './types';
import { words } from './words';

/** The notifications of the person signed in: a customer, a maalem, or both. */
@Injectable({ providedIn: 'root' })
export class Notices {
  private readonly api = inject(Api);
  private readonly router = inject(Router);

  readonly list = signal<Notice[] | null>(null);
  readonly unread = signal(0);
  /** May this browser show them outside the page? null: it cannot (an iPhone in Safari). */
  readonly system = signal(typeof Notification === 'undefined' ? null : Notification.permission);
  /** The newest one already known. What was there before the page opened is not announced. */
  private newest: number | null = null;
  private person = 0;

  /** Something may be new. Silent: the next change tries again. */
  readonly sync = oneAtATime(() => this.load().catch(() => undefined));

  /** Somebody else is signed in, or nobody. */
  reset(): void {
    this.person++;
    this.newest = null;
    this.list.set(null);
    this.unread.set(0);
  }

  async load(): Promise<void> {
    const person = this.person;
    const page = await this.api.get<NoticesPage>('/notifications');
    if (person !== this.person) return;
    this.list.set(page.notifications);
    this.unread.set(page.unread);
    const known = this.newest;
    this.newest = Math.max(known ?? 0, page.notifications[0]?.id ?? 0);
    if (known === null || document.visibilityState === 'visible') return;
    const fresh = page.notifications.filter((notice) => notice.id > known && !notice.is_read);
    for (const notice of fresh.reverse()) await this.show(notice);
  }

  async read(notice: Notice): Promise<void> {
    if (!notice.is_read) await this.api.post(`/notifications/${notice.id}/read`);
    await this.load();
  }

  async readAll(): Promise<void> {
    const newest = this.list()?.[0];
    if (newest) await this.api.post('/notifications/read-all', { up_to: newest.id });
    await this.load();
  }

  /** The browser asks the person. Only after a press: browsers block a page that asks by itself. */
  async turnOn(): Promise<void> {
    this.system.set(await Notification.requestPermission());
  }

  /** A notification of the phone or the computer. */
  private async show(notice: Notice): Promise<void> {
    if (this.system() !== 'granted') return;
    const url = linkOf(notice);
    const title = words().news[notice.kind] ?? texts.brand;
    const options: NotificationOptions = {
      body: notice.job ? `${nameOf(notice.job.problem)}${texts.comma}${areaOf(notice.job)}` : '',
      tag: `maalem-${notice.id}`, // two open tabs show it once
      icon: '/favicon.ico',
      lang: language(),
      dir: language() === 'ar' ? 'rtl' : 'ltr',
      data: { url },
    };
    try {
      // Phones only accept them from a service worker (public/sw.js).
      await navigator.serviceWorker.register('/sw.js');
      await (await navigator.serviceWorker.ready).showNotification(title, options);
    } catch {
      try {
        const shown = new Notification(title, options);
        shown.onclick = () => {
          window.focus();
          if (url) void this.router.navigateByUrl(url);
          shown.close();
        };
      } catch {
        // this browser cannot: the bell still says it
      }
    }
  }
}

/** The page that shows what the notification says. */
export function linkOf(notice: Notice): string | null {
  if (!notice.job) return null;
  const id = notice.job.id;
  switch (notice.kind) {
    case 'job_new':
      return `/maalem/jobs/${id}`;
    case 'offer_new':
      return `/jobs/${id}/offers`;
    case 'offer_accepted':
    case 'offer_refused':
    case 'offer_not_chosen':
    case 'job_cancelled':
      return `/maalem/applications/${id}`;
    default:
      return `/jobs/${id}`;
  }
}
