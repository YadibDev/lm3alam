import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';

import { Api } from '../base/api';
import { amount, rating } from '../base/format';
import { TradeIcon } from '../base/icons';
import { onJobChanged } from '../base/job-changes';
import { PageState } from '../base/page-state';
import { Session } from '../base/session';
import { nameOf, texts } from '../texts/texts';
import { MaalemHeader } from './maalem-header';
import { codeOf, MaalemStore } from './maalem-store';
import { Earnings } from './types';
import { dayLabel, problemText, words } from './words';

const REFRESH_MS = 30_000;

/** "Gains": the money of the week, the rating and the closed jobs. */
@Component({
  selector: 'app-earnings-page',
  imports: [TradeIcon, PageState, MaalemHeader],
  templateUrl: './earnings-page.html',
  styleUrl: './earnings-page.css',
})
export class EarningsPage implements OnInit {
  protected readonly t = texts;
  protected readonly words = words;
  protected readonly nameOf = nameOf;
  protected readonly amount = amount;
  protected readonly rating = rating;
  protected readonly dayLabel = dayLabel;
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  private readonly store = inject(MaalemStore);

  protected readonly earnings = signal<Earnings | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly loadingMore = signal(false);

  constructor() {
    const stop = onJobChanged(
      0,
      () => (this.earnings() ? this.load().catch(() => undefined) : undefined),
      REFRESH_MS,
    );
    inject(DestroyRef).onDestroy(stop);
  }

  ngOnInit(): void {
    void this.start();
  }

  protected async start(): Promise<void> {
    this.error.set(null);
    try {
      if (!this.session.me()) return this.signUp();
      if (!this.store.me()) await this.store.start();
      await this.load();
    } catch (problem) {
      const code = codeOf(problem);
      if (code === 'not_maalem' || code === 'maalem_pending') return this.signUp();
      this.error.set(problemText(code));
    }
  }

  /** `/maalem` explains how to become a maalem. */
  private signUp(): void {
    void this.router.navigateByUrl('/maalem', { replaceUrl: true });
  }

  /** Asks for as many as the screen shows, so "Voir plus" is not undone. */
  private async load(): Promise<void> {
    const shown = this.earnings()?.jobs.length ?? 0;
    if (shown > 50) return; // shortcut: more than one page of the server, a new visit shows the newest
    this.earnings.set(
      await this.api.get<Earnings>(`/maalem/earnings?limit=${Math.max(20, shown)}`),
    );
  }

  protected async more(): Promise<void> {
    const shown = this.earnings()!;
    this.loadingMore.set(true);
    this.error.set(null);
    try {
      const page = await this.api.get<Earnings>(`/maalem/earnings?before=${shown.next}`);
      const known = new Set(shown.jobs.map((job) => job.id));
      this.earnings.set({
        ...page,
        jobs: [...shown.jobs, ...page.jobs.filter((job) => !known.has(job.id))],
      });
    } catch (problem) {
      this.error.set(problemText(codeOf(problem)));
    } finally {
      this.loadingMore.set(false);
    }
  }
}
