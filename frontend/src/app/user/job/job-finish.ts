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
import { Header } from '../../base/header';
import { Icon } from '../../base/icon';
import { Avatar } from '../../base/icons';
import { Layout } from '../../base/layout';
import { Stars } from '../../base/stars';
import { Job } from '../../base/types';
import { errorText, nameOf, texts } from '../../texts/texts';

/** "Travail terminé": the amount paid (rule 16), then the note (rule 17). Also the closed job. */
@Component({
  selector: 'app-job-finish',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, Header, Icon, Avatar, Stars],
  templateUrl: './job-finish.html',
  styleUrl: './job-finish.css',
})
export class JobFinish {
  readonly job = input.required<Job>();
  readonly changed = output<Job>();

  protected readonly t = texts;
  protected readonly nameOf = nameOf;
  protected readonly layout = inject(Layout);
  private readonly api = inject(Api);

  protected readonly name = computed(() => this.job().maalem?.name ?? '');
  /** The price the user accepted: the final price, or the visit when the final price was refused. */
  protected readonly agreed = computed(
    () => this.job().agreed_price ?? this.job().visit_price ?? this.job().customer_price,
  );
  protected readonly amountText = signal('');
  protected readonly amount = computed(() => {
    const text = this.amountText().replace(/\s/g, '');
    return /^\d{1,6}$/.test(text) ? Number(text) : null;
  });
  protected readonly amountNote = computed(() => {
    const amount = this.amount();
    const agreed = this.agreed();
    if (amount === null || agreed === null) return null;
    if (amount === agreed) return { kind: 'same', text: texts.finish.same };
    return amount > agreed
      ? { kind: 'more', text: texts.finish.more(agreed) }
      : { kind: 'less', text: texts.finish.less(agreed) };
  });

  protected readonly stars = signal(0);
  protected readonly comment = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  /** The amount starts at the accepted price (a number, so a fresh copy of the job does not reset it). */
  private readonly startAmount = computed(() => this.agreed());

  constructor() {
    effect(() => {
      const agreed = this.startAmount();
      this.amountText.set(agreed === null ? '' : String(agreed));
    });
  }

  protected typedAmount(event: Event): void {
    this.amountText.set((event.target as HTMLInputElement).value);
    this.error.set(null);
  }

  protected typedComment(event: Event): void {
    this.comment.set((event.target as HTMLTextAreaElement).value);
  }

  /** "Confirmer et terminer": the amount first; the note right after, if one was chosen. */
  protected async confirm(): Promise<void> {
    const amount = this.amount();
    if (amount === null) {
      this.error.set(texts.finish.amountNeeded);
      return;
    }
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const id = this.job().id;
    let job: Job;
    try {
      job = await this.api.post<Job>(`/jobs/${id}/confirm`, { amount_paid: amount });
    } catch (problem) {
      this.error.set(errorText(problem instanceof ApiError ? problem.code : 'generic'));
      this.busy.set(false);
      return;
    }
    // The rating is sent right after (the server takes it once the job is closed).
    if (this.stars() > 0 && job.can_rate) {
      try {
        await this.api.post(`/jobs/${id}/rating`, {
          stars: this.stars(),
          comment: this.comment().trim(),
        });
        job = await this.api.get<Job>(`/jobs/${id}`);
      } catch (problem) {
        // The job is closed: the stars stay on the page, "Envoyer ma note" sends them again.
        this.error.set(errorText(problem instanceof ApiError ? problem.code : 'generic'));
      }
    }
    this.busy.set(false);
    this.changed.emit(job);
  }

  /** The note of a closed job (within 3 days). */
  protected async rate(): Promise<void> {
    if (this.stars() === 0) {
      this.error.set(texts.finish.starsLabel);
      return;
    }
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const id = this.job().id;
    try {
      await this.api.post(`/jobs/${id}/rating`, {
        stars: this.stars(),
        comment: this.comment().trim(),
      });
      this.changed.emit(await this.api.get<Job>(`/jobs/${id}`));
    } catch (problem) {
      this.error.set(errorText(problem instanceof ApiError ? problem.code : 'generic'));
    } finally {
      this.busy.set(false);
    }
  }
}
