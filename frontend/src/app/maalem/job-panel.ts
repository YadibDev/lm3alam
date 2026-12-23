import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { phoneNumber, rating } from '../base/format';
import { ConfirmSheet } from '../base/confirm-sheet';
import { Icon } from '../base/icon';
import { JobSteps, STEP_OF } from '../base/job-steps';
import { PageState } from '../base/page-state';
import { ago } from '../notifications/words';
import { areaOf, nameOf, texts } from '../texts/texts';
import { JobWork } from './job-work';
import { codeOf, MaalemStore } from './maalem-store';
import { OfferForm } from './offer-form';
import { PhotoGallery } from './photo-gallery';
import { JobDetail } from './types';
import { VoicePlayer } from './voice-player';
import { problemText, words } from './words';

/** One job: its details, then the form, the offer that waits, or the answer of the customer. */
@Component({
  selector: 'app-job-panel',
  imports: [
    RouterLink,
    ConfirmSheet,
    Icon,
    JobSteps,
    JobWork,
    PageState,
    OfferForm,
    PhotoGallery,
    VoicePlayer,
  ],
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
  private readonly sheet = viewChild.required(ConfirmSheet);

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
  /** Where the accepted job is now. */
  protected readonly state = computed<{ title: string; text: string }>(() => {
    const w = words();
    const job = this.job();
    const work = job?.work;
    if (this.view() === 'sent') return { title: w.sentTitle, text: w.sentText };
    if (work?.pending_price) return { title: w.waitingTitle, text: w.waitingText };
    switch (job?.status) {
      case 'arrived':
        return {
          title: w.arrivedTitle,
          text: work?.agreed_price === null ? w.arrivedVisit : w.arrivedFixed,
        };
      case 'working':
        return { title: w.workingTitle, text: w.workingText };
      case 'finished':
        return { title: w.finishedTitle, text: w.finishedText };
      case 'closed':
        return work?.result === 'visit_only'
          ? { title: w.visitOnlyTitle, text: w.visitOnlyText(job.amount_paid ?? 0) }
          : { title: w.paidTitle, text: w.paidText(job.amount_paid ?? 0) };
      default:
        return { title: w.acceptedTitle, text: w.acceptedText };
    }
  });
  protected readonly inWork = computed(() =>
    ['assigned', 'arrived', 'working'].includes(this.job()?.work ? this.job()!.status : ''),
  );
  /** The chosen maalem: the four steps of the customer's page. */
  protected readonly step = computed(() => STEP_OF[this.job()?.status ?? ''] ?? null);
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

  /** The chosen maalem moved the job on. */
  protected moved(job: JobDetail): void {
    if (job.id !== this.jobId()) return;
    this.job.set(job);
    this.changed.emit();
  }

  protected async withdraw(offerId: number): Promise<void> {
    const sure = {
      title: words().withdrawSure,
      text: words().withdrawText,
      yes: words().withdraw,
      no: words().keep,
      danger: true,
    };
    if (this.busy() || !(await this.sheet().ask(sure))) return;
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
