import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  OnInit,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Api, ApiError } from '../../base/api';
import { Header } from '../../base/header';
import { Icon, problemIcon } from '../../base/icon';
import { emptyDraft, JobDraft, JobDrafts } from '../../base/jobDraft';
import { Layout } from '../../base/layout';
import { PageState } from '../../base/page-state';
import { PlaceList } from '../../base/place-list';
import { PlaceMap } from '../../base/place-map';
import { myPosition } from '../../base/places';
import { PricePicker } from '../../base/price-picker';
import { Session } from '../../base/session';
import { Job, NewJobBody, Problem, TradesResponse } from '../../base/types';
import { errorText, nameOf, problemA, texts } from '../../texts/texts';
import { MediaPicker } from './media-picker';
import { PlaceSheet } from './place-sheet';

const DESCRIPTION_MAX = 300;
/** A request that met a lost connection tries again after 2 s, then 4 s, 8 s, 15 s, 15 s... */
const RESEND_FIRST_MS = 2000;
const RESEND_MAX_MS = 15000;

/** Route `/new/:trade`: the problem, photos and voice, the place and the price. Phone: 2 steps. */
@Component({
  selector: 'app-new-job-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgTemplateOutlet,
    RouterLink,
    Header,
    Icon,
    PageState,
    PlaceMap,
    PricePicker,
    MediaPicker,
    PlaceSheet,
  ],
  templateUrl: './new-job-page.html',
  styleUrl: './new-job-page.css',
})
export class NewJobPage implements OnInit {
  /** Route parameter. */
  readonly trade = input.required<string>();
  /** `?step=2` shows the place and the price on a phone. */
  readonly step = input<string | undefined>();
  /** `?send=1` after the login: send the kept draft without asking again. */
  readonly send = input<string | undefined>();

  protected readonly t = texts;
  protected readonly nameOf = nameOf;
  protected readonly layout = inject(Layout);
  protected readonly session = inject(Session);
  private readonly api = inject(Api);
  private readonly drafts = inject(JobDrafts);
  private readonly places = inject(PlaceList);
  private readonly router = inject(Router);
  private readonly placeSheet = viewChild(PlaceSheet);

  protected readonly catalog = signal<TradesResponse | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly draft = this.drafts.draft;

  protected readonly tradeInfo = computed(
    () => this.catalog()?.trades.find((item) => item.id === this.trade()) ?? null,
  );
  protected readonly tradeName = computed(() => {
    const trade = this.tradeInfo();
    return trade ? nameOf(trade) : '';
  });
  protected readonly placeLabel = computed(() => {
    const place = this.draft().place;
    return place ? this.placeName(place.areaName) : texts.newJob.where;
  });
  protected readonly problems = computed(() => this.tradeInfo()?.problems ?? []);
  protected readonly problem = computed(
    () => this.problems().find((item) => item.id === this.draft().problemTypeId) ?? null,
  );
  protected readonly usual = computed(() => usualPrice(this.problem()));
  protected readonly legend = computed(() => {
    const usual = this.usual();
    const problem = this.problem();
    return usual && problem ? texts.price.usual(problemA(problem.id), usual.low, usual.high) : null;
  });
  protected readonly rules = computed(() => this.catalog()?.rules ?? null);
  protected readonly phoneStep = computed(() => (this.step() === '2' ? 2 : 1));

  /** The price on the tape; the draft keeps null when the user does not know the price. */
  protected readonly unknownPrice = computed(
    () => this.drafts.priceTouched() && this.draft().customerPrice === null,
  );
  protected readonly tapePrice = signal(100);

  protected readonly descriptionLeft = computed(
    () => DESCRIPTION_MAX - this.draft().description.length,
  );
  protected readonly formError = signal<string | null>(null);

  protected readonly locating = signal(false);
  protected readonly placeNote = signal<string | null>(null);
  protected readonly nearCount = signal<number | null>(null);

  protected readonly sending = signal(false);
  /** The connection was lost while sending: the request is kept and leaves again by itself. */
  protected readonly waiting = signal(false);
  protected readonly busy = computed(() => this.sending() || this.waiting());
  protected readonly sendError = signal<{ text: string; jobLink: string | null } | null>(null);
  protected readonly sendLabel = computed(() => {
    if (this.busy()) return texts.newJob.sending;
    const count = this.nearCount();
    return count ? texts.newJob.sendTo(this.trade(), count) : texts.newJob.sendPlain;
  });

  private readonly uploaded = new WeakMap<File, number>();
  private resendDelay = RESEND_FIRST_MS;
  private stopResend = (): void => {};
  private readonly stopResendOnLeave = inject(DestroyRef).onDestroy(() => this.stopResend());

  /** The town of the draft in the chosen language (the draft keeps the name as the server writes it). */
  protected placeName(name: string): string {
    return this.places.label(name);
  }

  constructor() {
    // The tape starts in the middle of the usual price, or at 100 DH, until the user moves it.
    effect(() => {
      const price = this.draft().customerPrice;
      const usual = this.usual();
      if (price !== null) this.tapePrice.set(price);
      else if (!untracked(() => this.drafts.priceTouched()))
        this.tapePrice.set(usual ? middle(usual) : 100);
    });

    // "Envoyer à 12 plombiers": how many would get the job from this place.
    effect((onCleanup) => {
      const place = this.draft().place;
      const trade = this.trade();
      if (!place) return;
      const timer = setTimeout(() => void this.countNear(trade, place.lat, place.lng), 250);
      onCleanup(() => clearTimeout(timer));
    });

    // The place is needed on the price step (phone) and at once on a computer.
    effect(() => {
      const needPlace = this.layout.desktop() || this.phoneStep() === 2;
      if (needPlace && this.catalog() && !untracked(() => this.draft().place))
        untracked(() => void this.findPlace());
    });
  }

  async ngOnInit(): Promise<void> {
    await this.drafts.restore();
    const draft = this.drafts.draft();
    if (draft.tradeId !== this.trade()) {
      // Another trade: a new draft, but the same house.
      this.drafts.set({ ...emptyDraft(this.trade()), place: draft.place }, false);
    }
    await this.load();
    if (
      this.send() === '1' &&
      this.drafts.sendAfterLogin &&
      this.session.signedIn() &&
      this.tradeInfo()
    ) {
      this.drafts.sendAfterLogin = false;
      await this.sendJob();
    }
  }

  async load(): Promise<void> {
    this.loadError.set(null);
    try {
      const [catalog] = await Promise.all([
        this.api.get<TradesResponse>('/trades'),
        this.places.load(),
      ]);
      this.catalog.set(catalog);
      const trade = this.tradeInfo();
      if (!trade) this.loadError.set(texts.newJob.tradeUnknown);
      else if (!trade.is_open) this.loadError.set(texts.errors.trade_closed);
    } catch (error) {
      this.loadError.set(error instanceof ApiError ? errorText(error.code) : texts.page.error);
    }
  }

  // ------------------------------------------------------------ the form

  protected chooseProblem(problem: Problem): void {
    this.formError.set(null);
    this.drafts.update({ problemTypeId: problem.id });
  }

  protected describe(event: Event): void {
    this.drafts.update({
      description: (event.target as HTMLTextAreaElement).value.slice(0, DESCRIPTION_MAX),
    });
  }

  protected setPhotos(photos: File[]): void {
    this.drafts.update({ photos });
  }

  protected setVoice(voice: File | null): void {
    this.drafts.update({ voice });
  }

  protected setPrice(price: number): void {
    this.tapePrice.set(price);
    this.drafts.update({ customerPrice: price });
  }

  protected toggleUnknown(event: Event): void {
    const unknown = (event.target as HTMLInputElement).checked;
    this.drafts.update({ customerPrice: unknown ? null : this.tapePrice() });
  }

  protected changePlace(): void {
    this.placeSheet()?.open(this.draft().place);
  }

  protected setPlace(place: NonNullable<JobDraft['place']>): void {
    this.placeNote.set(null);
    this.drafts.update({ place });
  }

  /** Phone, step 1 → step 2. */
  protected next(): void {
    const error = this.problemError();
    this.formError.set(error);
    if (error) return;
    void this.router.navigate([], { queryParams: { step: 2 }, queryParamsHandling: 'merge' });
  }

  protected backToStep1(): void {
    void this.router.navigate([], {
      queryParams: { step: null, send: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  // ------------------------------------------------------------ sending

  async sendJob(): Promise<void> {
    if (this.sending()) return;
    this.stopResend();
    if (!this.waiting()) this.sendError.set(null); // the "connection lost" line stays while it tries again
    const problemError = this.problemError();
    if (problemError) {
      this.formError.set(problemError);
      if (!this.layout.desktop()) this.backToStep1();
      return;
    }
    const draft = this.draft();
    if (!draft.place) {
      this.sendError.set({ text: texts.newJob.placeFirst, jobLink: null });
      return;
    }
    if (!this.session.signedIn()) {
      // No account before the button: keep everything, send right after the login.
      await this.drafts.keepForLogin();
      const step = this.layout.desktop() ? '' : 'step=2&';
      await this.router.navigate(['/login'], {
        queryParams: { next: `/new/${this.trade()}?${step}send=1` },
      });
      return;
    }

    this.sending.set(true);
    let lost = false;
    try {
      const mediaIds: number[] = [];
      for (const photo of draft.photos) mediaIds.push(await this.uploadOnce(photo, 'photo'));
      if (draft.voice) mediaIds.push(await this.uploadOnce(draft.voice, 'voice'));
      const body: NewJobBody = {
        trade_id: this.trade(),
        problem_type_id: draft.problemTypeId!,
        description: draft.description.trim(),
        media_ids: mediaIds,
        area_name: draft.place.areaName,
        lat: draft.place.lat,
        lng: draft.place.lng,
        address_note: draft.place.note.trim(),
        customer_price: this.unknownPrice() ? null : this.tapePrice(),
      };
      const job = await this.api.post<Job>('/jobs', body, { idempotencyKey: this.drafts.sendKey });
      this.waiting.set(false);
      this.resendDelay = RESEND_FIRST_MS;
      await this.drafts.clear();
      void this.session.refreshJobs();
      await this.router.navigateByUrl(`/jobs/${job.id}`, { replaceUrl: true });
    } catch (error) {
      const code = error instanceof ApiError ? error.code : 'generic';
      if (code === 'network') {
        lost = true;
        this.sendError.set({ text: errorText(code), jobLink: null });
        return;
      }
      this.waiting.set(false);
      if (code === 'not_signed_in') {
        this.session.signOut();
        this.sending.set(false);
        return this.sendJob();
      }
      let jobLink: string | null = null;
      if (code === 'job_already_open') {
        await this.session.refreshJobs();
        const open = this.session.activeJob();
        jobLink = open ? `/jobs/${open.id}` : null;
      }
      this.sendError.set({ text: errorText(code), jobLink });
    } finally {
      this.sending.set(false);
      if (lost) this.sendWhenBack();
    }
  }

  /**
   * The connection is lost: the request is kept, and leaves again as soon as the browser says it is
   * back, or at the next try (2 s, 4 s, 8 s, then every 15 s: a phone can say "online" while the
   * server cannot be reached). It goes with the same Idempotency-Key, so a request that did arrive
   * (only its answer was lost) gives back the same job, never a second one.
   */
  private sendWhenBack(): void {
    this.waiting.set(true);
    const again = () => void this.sendJob();
    const timer = setTimeout(again, this.resendDelay);
    this.resendDelay = Math.min(this.resendDelay * 2, RESEND_MAX_MS);
    window.addEventListener('online', again);
    this.stopResend = () => {
      clearTimeout(timer);
      window.removeEventListener('online', again);
      this.stopResend = () => {};
    };
  }

  private problemError(): string | null {
    const problem = this.problem();
    if (!problem) return texts.newJob.choose;
    if (problem.needs_description && !this.draft().description.trim())
      return texts.newJob.describeNeeded;
    return null;
  }

  private async uploadOnce(file: File, kind: 'photo' | 'voice'): Promise<number> {
    const known = this.uploaded.get(file);
    if (known) return known;
    const media = await this.api.upload<{ id: number }>(kind, file);
    this.uploaded.set(file, media.id);
    return media.id;
  }

  /** The phone's position, if the user allows it. Else the user places the house on the map ("Choisir sur la carte"). */
  private async findPlace(): Promise<void> {
    this.locating.set(true);
    try {
      const point = await myPosition();
      if (this.places.has(point)) {
        this.drafts.update({
          place: { areaName: this.places.nameAt(point), lat: point.lat, lng: point.lng, note: '' },
        });
        return;
      }
      this.placeNote.set(texts.newJob.positionFar);
    } catch {
      this.placeNote.set(texts.newJob.positionRefused);
    } finally {
      this.locating.set(false);
    }
  }

  private async countNear(trade: string, lat: number, lng: number): Promise<void> {
    try {
      const near = await this.api.get<TradesResponse>(`/trades?lat=${lat}&lng=${lng}`);
      this.nearCount.set(near.trades.find((item) => item.id === trade)?.available_count ?? 0);
    } catch {
      this.nearCount.set(null);
    }
  }

  protected readonly problemIcon = problemIcon;
}

function usualPrice(problem: Problem | null): { low: number; high: number } | null {
  if (!problem || problem.usual_price_low === null || problem.usual_price_high === null)
    return null;
  return { low: problem.usual_price_low, high: problem.usual_price_high };
}

function middle(usual: { low: number; high: number }): number {
  return Math.round((usual.low + usual.high) / 2 / 10) * 10;
}
