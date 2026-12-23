import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Api, ApiError } from '../../base/api';
import { dayAndMonth, rating } from '../../base/format';
import { Header } from '../../base/header';
import { Icon } from '../../base/icon';
import { Minutes } from '../../base/minutes';
import { Avatar } from '../../base/icons';
import { onJobChanged } from '../../base/job-changes';
import { Layout } from '../../base/layout';
import { PageState } from '../../base/page-state';
import { Session } from '../../base/session';
import { Stars } from '../../base/stars';
import { Job, MaalemCard, Offer } from '../../base/types';
import { areaOf, errorText, texts, workers } from '../../texts/texts';

/** GET /maalems/{id}: the facts of an offer card, with more reviews. */
interface Profile extends MaalemCard {
  trade_ids: string[];
}

/**
 * Route `/maalems/:id`: who this maalem is and what the clients say.
 * When the maalem has an offer on the open job of the user, it can be accepted here too.
 */
@Component({
  selector: 'app-maalem-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Minutes, Avatar, Header, Icon, PageState, RouterLink, Stars],
  styleUrl: './maalem-profile.css',
  templateUrl: './maalem-profile.html',
})
export class MaalemProfile {
  /** Route parameter. */
  readonly id = input.required<string>();

  protected readonly t = texts;
  protected readonly day = dayAndMonth;
  protected readonly layout = inject(Layout);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly session = inject(Session);

  protected readonly profile = signal<Profile | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly note = computed(() => rating(this.profile()?.rating ?? null));
  /** "Plombier à Agadir" */
  protected readonly tradeAt = computed(() => {
    const profile = this.profile();
    if (!profile) return '';
    const words = profile.trade_ids.map((trade) => workers(trade, 1)).join(texts.comma);
    const trades = words.charAt(0).toUpperCase() + words.slice(1);
    const area = areaOf(profile);
    return trades && area ? texts.offers.tradeAt(trades, area) : trades || area;
  });

  /** The user has one open job at most. */
  protected readonly openJobId = computed(
    () => this.session.activeJobs().find((job) => job.status === 'open')?.id ?? null,
  );
  protected readonly offers = signal<Offer[] | null>(null);
  protected readonly offer = computed(
    () => this.offers()?.find((offer) => offer.maalem.id === Number(this.id())) ?? null,
  );
  protected readonly acceptText = computed(() => {
    const offer = this.offer();
    if (!offer) return '';
    return offer.kind === 'visit'
      ? texts.offers.acceptVisit(offer.amount)
      : texts.offers.acceptFixed(offer.amount);
  });

  /** The offer was here and is gone: "Said vient de prendre un autre travail." */
  protected readonly taken = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly busy = signal(false);

  constructor() {
    void this.session.refreshJobs();
    effect(() => {
      this.id();
      untracked(() => {
        this.taken.set(false);
        this.message.set(null);
        void this.load();
      });
    });
    effect((onCleanup) => {
      const jobId = this.openJobId();
      if (jobId === null) {
        this.offers.set(null);
        return;
      }
      untracked(() => void this.loadOffers(jobId));
      onCleanup(onJobChanged(jobId, () => this.loadOffers(jobId)));
    });
  }

  protected async load(): Promise<void> {
    const id = this.id();
    this.profile.set(null);
    this.error.set(null);
    try {
      const profile = await this.api.get<Profile>(`/maalems/${encodeURIComponent(id)}`);
      if (id === this.id()) this.profile.set(profile);
    } catch (problem) {
      const code = problem instanceof ApiError ? problem.code : 'generic';
      // "invalid": the address holds something that is not a number
      if (id === this.id()) this.error.set(errorText(code === 'invalid' ? 'not_found' : code));
    }
  }

  private async loadOffers(jobId: number): Promise<void> {
    try {
      const fresh = await this.api.get<Offer[]>(`/jobs/${jobId}/offers`);
      if (jobId !== this.openJobId()) return;
      const before = this.offer();
      this.offers.set(fresh);
      if (this.offer()) {
        this.taken.set(false);
      } else if (before) {
        // no offers are listed for a job that is over: only an open one lost its maalem
        await this.session.refreshJobs();
        this.taken.set(this.openJobId() === jobId);
      }
    } catch {
      // the last offers stay; the profile shows its own errors
    }
  }

  /** The same request as on the offers page, with the amount the user sees (rule 9). */
  protected async accept(offer: Offer): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set(null);
    try {
      const job = await this.api.post<Job>(`/offers/${offer.id}/accept`, { amount: offer.amount });
      void this.session.refreshJobs();
      await this.router.navigate(['/jobs', job.id], { replaceUrl: true });
    } catch (problem) {
      const code = problem instanceof ApiError ? problem.code : 'generic';
      if (code !== 'offer_gone') this.message.set(errorText(code));
      const jobId = this.openJobId();
      if (code === 'job_gone') await this.session.refreshJobs();
      else if (jobId !== null) await this.loadOffers(jobId);
    } finally {
      this.busy.set(false);
    }
  }
}
