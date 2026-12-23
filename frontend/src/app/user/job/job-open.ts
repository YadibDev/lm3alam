import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api, ApiError } from '../../base/api';
import { minutesSince, minutesUntil } from '../../base/format';
import { Header } from '../../base/header';
import { Icon } from '../../base/icon';
import { Minutes } from '../../base/minutes';
import { Layout } from '../../base/layout';
import { MediaImg } from '../../base/media-img';
import { preparePhoto } from '../../base/photos';
import { PricePicker } from '../../base/price-picker';
import { Job } from '../../base/types';
import { areaOf, errorText, nameOf, problemA, problemYour, texts } from '../../texts/texts';

/** An open job: "Votre demande est envoyée", the offers bar, or "Pas encore d'offre" after 5 minutes. */
@Component({
  selector: 'app-job-open',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Minutes, NgTemplateOutlet, RouterLink, Header, Icon, MediaImg, PricePicker],
  templateUrl: './job-open.html',
  styleUrl: './job-open.css',
})
export class JobOpen {
  readonly job = input.required<Job>();
  readonly now = input.required<number>();
  readonly cancel = output<void>();
  readonly editPrice = output<void>();
  readonly changed = output<Job>();

  protected readonly t = texts;
  protected readonly nameOf = nameOf;
  protected readonly areaOf = areaOf;
  protected readonly layout = inject(Layout);
  private readonly api = inject(Api);

  protected readonly minutesLeft = computed(() =>
    minutesUntil(this.job().expires_at, 0, this.now()),
  );
  protected readonly photo = computed(
    () => this.job().media.find((item) => item.kind === 'photo') ?? null,
  );
  protected readonly photos = computed(
    () => this.job().media.filter((item) => item.kind === 'photo').length,
  );
  protected readonly told = computed(() => {
    const job = this.job();
    return job.maalems_told > 0
      ? texts.sent.told(job.trade.id, job.maalems_told)
      : texts.sent.toldNobody;
  });
  protected readonly offersTitle = computed(() =>
    texts.sent.offersFor(this.job().offers_count, problemYour(this.job().problem.id)),
  );
  protected readonly notice = computed(() => {
    const notice = this.job().notice;
    if (!notice) return null;
    return notice.kind === 'sent_again'
      ? texts.sent.sentAgain(notice.maalem_name)
      : texts.sent.maalemCancelled(notice.maalem_name);
  });

  // "Pas encore d'offre" (problem table: no offer after 5 minutes)
  protected readonly noOffer = computed(
    () => this.job().no_offer_help && this.job().offers_count === 0,
  );
  protected readonly noOfferText = computed(() => {
    const job = this.job();
    const minutes = minutesSince(job.sent_at, 0, this.now());
    const below =
      job.customer_price !== null &&
      job.usual_price !== null &&
      job.customer_price < job.usual_price.low;
    return (
      texts.noOffer.text(job.trade.id, job.maalems_told, minutes) +
      (below ? ` ${texts.noOffer.below}` : '')
    );
  });
  protected readonly legend = computed(() => {
    const usual = this.job().usual_price;
    return usual ? texts.price.usual(problemA(this.job().problem.id), usual.low, usual.high) : null;
  });
  protected readonly newPrice = signal(100);
  protected readonly busy = signal(false);
  protected readonly message = signal<{ ok: boolean; text: string } | null>(null);

  /** The tape starts at the price the user gave (or the middle of the usual price). A number, so a
   * fresh copy of the same job (every few seconds) does not move the tape under the finger. */
  private readonly startPrice = computed(() => {
    const job = this.job();
    const usual = job.usual_price;
    return job.customer_price ?? (usual ? Math.round((usual.low + usual.high) / 20) * 10 : 100);
  });

  constructor() {
    effect(() => this.newPrice.set(this.startPrice()));
  }

  protected async sendPrice(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set(null);
    try {
      this.changed.emit(
        await this.api.patch<Job>(`/jobs/${this.job().id}`, { customer_price: this.newPrice() }),
      );
    } catch (problem) {
      this.message.set({
        ok: false,
        text: errorText(problem instanceof ApiError ? problem.code : 'generic'),
      });
    } finally {
      this.busy.set(false);
    }
  }

  protected async addPhoto(event: Event): Promise<void> {
    const field = event.target as HTMLInputElement;
    const file = field.files?.[0];
    field.value = '';
    if (!file || this.busy()) return;
    this.busy.set(true);
    this.message.set(null);
    try {
      const photo = await preparePhoto(file);
      const media = await this.api.upload<{ id: number }>('photo', photo);
      this.changed.emit(
        await this.api.patch<Job>(`/jobs/${this.job().id}`, { media_ids: [media.id] }),
      );
      this.message.set({ ok: true, text: texts.noOffer.photoAdded });
    } catch (problem) {
      this.message.set({
        ok: false,
        text: errorText(problem instanceof ApiError ? problem.code : 'bad_file'),
      });
    } finally {
      this.busy.set(false);
    }
  }
}
