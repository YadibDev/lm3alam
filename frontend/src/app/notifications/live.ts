import { computed, effect, inject, Injectable, untracked } from '@angular/core';
import { Router } from '@angular/router';

import { jobChanged, setLive } from '../base/job-changes';
import { Session } from '../base/session';
import { Notices } from './notices';

const TRY_AGAIN_MS = 10_000;

/**
 * The open connection to the server (backend/app/live.py) while somebody is signed in.
 * It says that a job changed; the pages then ask for it (base/job-changes.ts).
 */
@Injectable({ providedIn: 'root' })
export class Live {
  private readonly session = inject(Session);
  private readonly notices = inject(Notices);
  private readonly person = computed(() => this.session.me()?.id ?? null);
  private source: EventSource | null = null;
  private timer?: ReturnType<typeof setTimeout>;

  constructor() {
    const router = inject(Router);
    effect(() => {
      const person = this.person();
      untracked(() => {
        this.close();
        this.notices.reset();
        if (person !== null) this.open();
      });
    });
    // A press on a notification of the phone (public/sw.js).
    navigator.serviceWorker?.addEventListener('message', (event) => {
      if (typeof event.data?.open === 'string') void router.navigateByUrl(event.data.open);
    });
  }

  private open(): void {
    const source = (this.source = new EventSource('/api/v1/live'));
    source.onopen = () => {
      setLive(true);
      this.changed(0, true); // what happened while there was no connection
    };
    source.onmessage = (event) => {
      const { job, news } = JSON.parse(event.data) as { job: number; news: boolean };
      this.changed(job, news);
    };
    source.onerror = () => {
      setLive(false);
      // The browser connects again by itself, except after an error answer of the server.
      if (source.readyState !== EventSource.CLOSED) return;
      this.close();
      this.timer = setTimeout(() => this.open(), TRY_AGAIN_MS);
    };
  }

  private changed(job: number, news: boolean): void {
    jobChanged(job);
    if (news) void this.notices.sync();
    if (news || this.session.activeJobs().some((mine) => mine.id === job))
      void this.session.refreshJobs(); // "Mes travaux" in the header
  }

  private close(): void {
    clearTimeout(this.timer);
    this.source?.close();
    this.source = null;
    setLive(false);
  }
}
