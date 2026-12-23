import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { phoneNumber, rating } from '../base/format';
import { Icon } from '../base/icon';
import { JobSteps, STEP_OF } from '../base/job-steps';
import { PageState } from '../base/page-state';
import { ago } from '../notifications/words';
import { areaOf, nameOf, texts } from '../texts/texts';
import { codeOf, MaalemStore } from './maalem-store';
import { OfferForm } from './offer-form';
import { PhotoGallery } from './photo-gallery';
import { JobDetail } from './types';
import { VoicePlayer } from './voice-player';
import { problemText, progressText, words } from './words';

/** One job: its details, then the form, the offer that waits, or the answer of the customer. */
@Component({
  selector: 'app-job-panel',
  imports: [RouterLink, Icon, PageState, OfferForm, PhotoGallery, VoicePlayer, JobSteps],
  templateUrl: './job-panel.html',
  styleUrl: './job-panel.css',
})
export class JobPanel {
  readonly jobId = input.required<number>();
  readonly now = input.required<number>();
  /** Where the arrow of the phone goes. */
  readonly back = input.required<string>();
  /** The maalem sent, changed or withdrew an offer. */
  readonly changed = output<void>();

  protected readonly t = texts;
  protected readonly words = words;
  protected readonly nameOf = nameOf;
  protected readonly areaOf = areaOf;
  protected readonly ago = ago;
  protected readonly oneDecimal = rating;
  protected readonly phoneNumber = phoneNumber;
  private readonly store = inject(MaalemStore);

  protected readonly job = signal<JobDetail | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly message = signal<string | null>(null);
  protected readonly editing = signal(false);
  protected readonly busy = signal(false);

  protected readonly photos = computed(
    () => this.job()?.media.filter((m) => m.kind === 'photo') ?? [],
  );
  protected readonly voice = computed(
    () => this.job()?.media.find((m) => m.kind === 'voice') ?? null,
  );
  /** What the lower half shows. A withdrawn or not chosen offer can be sent again while the job is open. */
  protected readonly view = computed(() => {
    const job = this.job();
    const offer = job?.my_offer;
    if (offer?.state === 'pending') return this.editing() ? 'form' : 'sent';
    if (offer?.state === 'accepted') return 'accepted';
    if (job?.is_open && !offer?.refused && offer?.state !== 'cancelled') return 'form';
    return offer ? 'answered' : 'closed';
  });
  /** The chosen maalem: the four steps of the customer's page, and a sentence for each. */
  protected readonly step = computed(() => STEP_OF[this.job()?.status ?? ''] ?? null);
  protected readonly progress = computed(() => {
    const job = this.job();
    return job ? progressText(job.status, job.amount_paid) : null;
  });
  protected readonly map = computed(() => {
    const contact = this.job()?.contact;
    return contact
      ? `https://www.google.com/maps/dir/?api=1&destination=${contact.lat},${contact.lng}`
      : null;
  });

  constructor() {
    effect(() => {
      this.jobId();
      untracked(() => {
        this.job.set(null);
        this.editing.set(false);
        this.message.set(null);
        void this.load();
      });
    });
  }

  /** Also called by the page every few seconds: the last job stays while the connection is lost. */
  async load(): Promise<void> {
    const id = this.jobId();
    try {
      const job = await this.store.job(id);
      if (id !== this.jobId()) return;
      this.job.set(job);
      this.error.set(null);
      if (job.my_offer?.state !== 'pending') this.editing.set(false);
    } catch (problem) {
      if (id !== this.jobId()) return;
      const code = codeOf(problem);
      if (code === 'not_found') {
        this.job.set(null);
        this.error.set(words().closed);
      } else if (!this.job()) this.error.set(problemText(code));
    }
  }

  protected async done(): Promise<void> {
    this.editing.set(false);
    await this.load();
    this.changed.emit();
  }

  protected async withdraw(offerId: number): Promise<void> {
    if (this.busy() || !confirm(words().withdrawSure)) return;
    this.busy.set(true);
    this.message.set(null);
    try {
      await this.store.withdraw(offerId);
    } catch (problem) {
      this.message.set(problemText(codeOf(problem)));
    } finally {
      this.busy.set(false);
    }
    await this.done();
  }
}
