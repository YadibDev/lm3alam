import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { Header } from '../base/header';
import { Icon } from '../base/icon';
import { onJobChanged } from '../base/job-changes';
import { Layout } from '../base/layout';
import { PageState } from '../base/page-state';
import { Session } from '../base/session';
import { Bell } from '../notifications/bell';
import { Notices } from '../notifications/notices';
import { texts } from '../texts/texts';
import { ApplicationCard } from './application-card';
import { BecomeMaalem } from './become-maalem';
import { JobCard } from './job-card';
import { JobPanel } from './job-panel';
import { MaalemHeader } from './maalem-header';
import { codeOf, MaalemStore } from './maalem-store';
import { Filter } from './types';
import { problemText, words } from './words';

const REFRESH_MS = 10_000;

/**
 * "Travaux" of the maalem: `/maalem` (jobs near them) and `/maalem/applications`
 * ("Mes candidatures"), each with the job `/:id`. A computer shows the list and the
 * job side by side, a phone one of them.
 */
@Component({
  selector: 'app-maalem-page',
  imports: [
    Header,
    BecomeMaalem,
    RouterLink,
    Icon,
    PageState,
    MaalemHeader,
    Bell,
    JobCard,
    ApplicationCard,
    JobPanel,
  ],
  templateUrl: './maalem-page.html',
  styleUrls: ['./maalem-page.css', '../notifications/tool.css'],
})
export class MaalemPage implements OnInit {
  /** Route data and parameter. */
  readonly tab = input<'jobs' | 'applications'>('jobs');
  readonly id = input<string>();

  protected readonly t = texts;
  protected readonly words = words;
  protected readonly layout = inject(Layout);
  protected readonly store = inject(MaalemStore);
  private readonly session = inject(Session);
  private readonly notices = inject(Notices);
  private readonly panel = viewChild(JobPanel);

  /** Why there is no maalem to show. */
  protected readonly stranger = signal<'signed out' | 'not_maalem' | 'maalem_pending' | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly refreshing = signal(false);
  protected readonly toast = signal<{ text: string; failed: boolean } | null>(null);
  protected readonly now = signal(Date.now());
  private toastTimer?: ReturnType<typeof setTimeout>;

  protected readonly filters = computed<{ filter: Filter; text: string }[]>(() => [
    { filter: null, text: words().all },
    { filter: 'pending', text: words().pendingMany },
    { filter: 'accepted', text: words().acceptedMany },
    { filter: 'rejected', text: words().rejectedMany },
    { filter: 'done', text: words().doneMany },
  ]);
  protected readonly base = computed(() =>
    this.tab() === 'jobs' ? '/maalem' : '/maalem/applications',
  );
  protected readonly acceptedApplication = this.store.activeApplication;

  /** The job of the computer when the address names none: the first of the list, and it stays
   * when a newer one arrives above it. */
  private readonly first = signal<number | null>(null);
  protected readonly selected = computed(() => {
    if (this.id()) return Number(this.id());
    return this.layout.desktop() ? this.first() : null;
  });

  constructor() {
    effect(() => {
      const ids =
        this.tab() === 'jobs'
          ? this.store.jobs()?.map((job) => job.id)
          : this.store.applications()?.map((offer) => offer.job_id);
      if (ids) this.first.update((id) => (id !== null && ids.includes(id) ? id : (ids[0] ?? null)));
    });
    const stop = onJobChanged(0, () => this.poll(), REFRESH_MS); // 0: every job
    inject(DestroyRef).onDestroy(() => {
      stop();
      clearTimeout(this.toastTimer);
    });
  }

  ngOnInit(): void {
    void this.start();
  }

  protected async start(): Promise<void> {
    this.error.set(null);
    this.stranger.set(null);
    if (!this.session.me()) {
      this.stranger.set('signed out');
      return;
    }
    try {
      if (!this.store.me()) await this.store.start();
      await this.store.refresh();
    } catch (problem) {
      const code = codeOf(problem);
      if (code === 'not_maalem' || code === 'maalem_pending') this.stranger.set(code);
      else this.error.set(problemText(code));
    }
  }

  private async poll(): Promise<void> {
    this.now.set(Date.now());
    if (!this.store.me()) return;
    // Silent: a lost connection has its own red bar, and the next round tries again.
    await Promise.all([this.store.refresh(), this.panel()?.load()]).catch(() => undefined);
  }

  /** The refresh button. A second press waits for the first one. */
  protected async refresh(): Promise<void> {
    if (this.refreshing()) return;
    this.refreshing.set(true);
    try {
      await Promise.all([this.store.refresh(), this.panel()?.load(), this.notices.load()]);
      this.now.set(Date.now());
      this.say(words().refreshed);
    } catch (problem) {
      this.say(problemText(codeOf(problem)), true);
    } finally {
      this.refreshing.set(false);
    }
  }

  protected flip(on: boolean): Promise<void> {
    return this.attempt(() => this.store.setAvailable(on));
  }

  protected show(filter: Filter): Promise<void> {
    return this.attempt(() => this.store.show(filter));
  }

  protected more(): Promise<void> {
    return this.attempt(() => this.store.loadMore());
  }

  protected changed(): Promise<void> {
    return this.attempt(() => this.store.refresh());
  }

  private async attempt(work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (problem) {
      this.say(problemText(codeOf(problem)), true);
    }
  }

  private say(text: string, failed = false): void {
    clearTimeout(this.toastTimer);
    this.toast.set({ text, failed });
    this.toastTimer = setTimeout(() => this.toast.set(null), 4000);
  }
}
