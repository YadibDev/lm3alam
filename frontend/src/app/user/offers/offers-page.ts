import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';

import { Api, ApiError } from '../../base/api';
import { ConfirmSheet } from '../../base/confirm-sheet';
import { minutesUntil } from '../../base/format';
import { Header } from '../../base/header';
import { Icon } from '../../base/icon';
import { Minutes } from '../../base/minutes';
import { Avatar } from '../../base/icons';
import { Layout } from '../../base/layout';
import { MediaImg } from '../../base/media-img';
import { PageState } from '../../base/page-state';
import { Session } from '../../base/session';
import { Job, Offer } from '../../base/types';
import { areaOf, errorText, nameOf, problemYour, texts } from '../../texts/texts';
import { CancelSheet } from '../job/cancel-sheet';
import { PriceSheet } from '../job/price-sheet';
import { watchJob } from '../job/watch-job';
import { MaalemPanel } from './maalem-panel';
import { OfferCard } from './offer-card';
import { keepOrder, SortKey, sortOffers } from './order';

/** Route `/jobs/:id/offers`: compare the offers and accept one (rules 9 and 10). */
@Component({
  selector: 'app-offers-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    Minutes,
    Header,
    Icon,
    Avatar,
    MediaImg,
    PageState,
    OfferCard,
    MaalemPanel,
    CancelSheet,
    ConfirmSheet,
    PriceSheet,
  ],
  templateUrl: './offers-page.html',
  styleUrl: './offers-page.css',
})
export class OffersPage {
  /** Route parameter. */
  readonly id = input.required<string>();

  protected readonly t = texts;
  protected readonly nameOf = nameOf;
  protected readonly areaOf = areaOf;
  protected readonly layout = inject(Layout);
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly watch = watchJob(computed(() => Number(this.id())));

  protected readonly offers = signal<Offer[] | null>(null);
  protected readonly offersError = signal<string | null>(null);
  protected readonly sort = signal<SortKey>('eta');
  private readonly order = signal<number[]>([]);
  protected readonly shown = computed(() => {
    const byId = new Map((this.offers() ?? []).map((offer) => [offer.id, offer]));
    return this.order()
      .map((id) => byId.get(id))
      .filter((offer): offer is Offer => !!offer);
  });
  /** Computer: the offer whose maalem is shown on the right. */
  private readonly pickedId = signal<number | null>(null);
  protected readonly picked = computed(
    () => this.shown().find((offer) => offer.id === this.pickedId()) ?? this.shown()[0] ?? null,
  );

  /** Problem table: "Said vient de prendre un autre travail." */
  protected readonly taken = signal<{ name: string; photo: string | null } | null>(null);
  protected readonly message = signal<string | null>(null);
  protected readonly busy = signal(false);
  private readonly sheet = viewChild.required(ConfirmSheet);

  protected readonly minutesLeft = computed(() => {
    const job = this.watch.job();
    return job ? minutesUntil(job.expires_at, 0, this.watch.now()) : 0;
  });
  protected readonly title = computed(() => {
    const job = this.watch.job();
    const n = this.shown().length;
    if (!job) return '';
    return this.layout.desktop()
      ? texts.offers.title(n, problemYour(job.problem.id))
      : texts.offers.count(n);
  });
  protected readonly photo = computed(
    () => this.watch.job()?.media.find((item) => item.kind === 'photo') ?? null,
  );

  constructor() {
    // Every fresh copy of the job (a few seconds) brings the offers again.
    effect(() => {
      const job = this.watch.job();
      if (!job) return;
      if (job.status !== 'open') {
        untracked(() => void this.router.navigate(['/jobs', job.id], { replaceUrl: true }));
        return;
      }
      untracked(() => void this.loadOffers(job.id));
    });
  }

  private async loadOffers(jobId: number): Promise<void> {
    try {
      const fresh = await this.api.get<Offer[]>(`/jobs/${jobId}/offers`);
      const before = this.offers();
      if (before) {
        const still = new Set(fresh.map((offer) => offer.id));
        const gone = before.find((offer) => !still.has(offer.id));
        if (gone) this.taken.set({ name: gone.maalem.name, photo: gone.maalem.photo_url });
      }
      this.offers.set(fresh);
      this.order.update((order) => keepOrder(order, fresh, this.sort()));
      this.offersError.set(null);
    } catch (problem) {
      if (!this.offers())
        this.offersError.set(errorText(problem instanceof ApiError ? problem.code : 'generic'));
    }
  }

  protected sortBy(key: SortKey): void {
    this.sort.set(key);
    this.order.set(sortOffers(this.offers() ?? [], key).map((offer) => offer.id));
  }

  protected pick(offer: Offer): void {
    this.pickedId.set(offer.id);
  }

  /** "Accepter" with the amount the user sees (rule 9); one winner when two press at once (rule 10). */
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
      if (code === 'offer_gone')
        this.taken.set({ name: offer.maalem.name, photo: offer.maalem.photo_url });
      else this.message.set(errorText(code));
      if (code === 'job_gone') await this.watch.reload();
      else await this.loadOffers(this.watch.job()!.id);
    } finally {
      this.busy.set(false);
    }
  }

  /** "Refuser": the offer disappears here, and the maalem sees the answer. */
  protected async refuse(offer: Offer): Promise<void> {
    const sure = {
      title: texts.offers.refuseSure(offer.maalem.name),
      text: texts.offers.refuseText,
      yes: texts.offers.refuseYes,
      no: texts.offers.refuseNo,
      danger: true,
    };
    if (this.busy() || !(await this.sheet().ask(sure))) return;
    this.busy.set(true);
    this.message.set(null);
    try {
      await this.api.post(`/offers/${offer.id}/refuse`);
      // Taken away first, so the page does not say that the maalem took another job.
      this.offers.update((offers) => offers?.filter((item) => item.id !== offer.id) ?? null);
    } catch (problem) {
      this.message.set(errorText(problem instanceof ApiError ? problem.code : 'generic'));
    } finally {
      this.busy.set(false);
    }
    await this.loadOffers(this.watch.job()!.id);
  }

  protected jobChanged(job: Job): void {
    this.watch.set(job);
  }
}
