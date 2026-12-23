import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Api, ApiError, newKey } from '../../base/api';
import { Header } from '../../base/header';
import { PageState } from '../../base/page-state';
import { Session } from '../../base/session';
import { Job } from '../../base/types';
import { areaOf, errorText, nameOf, texts } from '../../texts/texts';
import { CancelSheet } from './cancel-sheet';
import { JobFinalPrice } from './job-final-price';
import { JobFinish } from './job-finish';
import { JobOpen } from './job-open';
import { JobWay } from './job-way';
import { PriceSheet } from './price-sheet';
import { watchJob } from './watch-job';

type View = 'open' | 'way' | 'price' | 'finish' | 'ended';

/** Route `/jobs/:id`: the page of one job, from "sent" to "closed". */
@Component({
  selector: 'app-job-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    Header,
    PageState,
    JobOpen,
    JobWay,
    JobFinalPrice,
    JobFinish,
    CancelSheet,
    PriceSheet,
  ],
  template: `
    @if (watch.job(); as job) {
      @switch (view()) {
        @case ('open') {
          <app-job-open
            [job]="job"
            [now]="watch.now()"
            (cancel)="cancelSheet.open(job)"
            (editPrice)="priceSheet.open(job)"
            (changed)="watch.set($event)"
          />
        }
        @case ('way') {
          <app-job-way
            [job]="job"
            [now]="watch.now()"
            (cancel)="cancelSheet.open(job)"
            (changed)="watch.set($event)"
          />
        }
        @case ('price') {
          <app-job-final-price [job]="job" (changed)="watch.set($event)" />
        }
        @case ('finish') {
          <app-job-finish [job]="job" (changed)="watch.set($event)" />
        }
        @default {
          <div class="page">
            <app-header active="jobs" />
            <main class="page-main side ended">
              <h1 class="page-title">{{ nameOf(job.problem) }}{{ t.comma }}{{ areaOf(job) }}</h1>
              <p>{{ endedText() }}</p>
              @if (againError()) {
                <p class="error-box" role="alert">{{ againError() }}</p>
              }
              <button type="button" class="btn btn-main" [disabled]="busy()" (click)="sendAgain()">
                {{ t.ended.sendAgain }}
              </button>
              <a routerLink="/home" class="btn btn-ink-outline">{{ t.ended.home }}</a>
            </main>
          </div>
        }
      }
    } @else {
      <div class="page">
        <app-header active="jobs" />
        <main class="page-main">
          <app-page-state [error]="watch.error()" (retry)="watch.reload()" />
        </main>
      </div>
    }
    <app-cancel-sheet #cancelSheet (cancelled)="watch.set($event)" />
    <app-price-sheet #priceSheet (changed)="watch.set($event)" />
  `,
  styles: `
    .ended {
      display: flex;
      flex-direction: column;
      gap: 16px;
      width: min(640px, 100%);
      margin-inline: auto;
      padding-block: 28px 32px;
    }
  `,
})
export class JobPage {
  /** Route parameter. */
  readonly id = input.required<string>();

  protected readonly t = texts;
  protected readonly nameOf = nameOf;
  protected readonly areaOf = areaOf;
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  protected readonly watch = watchJob(computed(() => Number(this.id())));

  protected readonly view = computed<View>(() => {
    const job = this.watch.job();
    switch (job?.status) {
      case 'open':
        return 'open';
      case 'assigned':
        return 'way';
      case 'arrived':
      case 'working':
        return job.pending_price ? 'price' : 'way';
      case 'finished':
      case 'closed':
        return 'finish';
      default:
        return 'ended';
    }
  });

  protected readonly endedText = computed(() => {
    const job = this.watch.job();
    if (job?.status === 'expired') return texts.ended.expired;
    return job?.cancelled_by_maalem ? texts.ended.cancelledByMaalem : texts.ended.cancelled;
  });

  protected readonly busy = signal(false);
  protected readonly againError = signal<string | null>(null);
  private againKey = newKey();

  /** "Envoyer à nouveau": the same job, as a new one (same photos, voice and price). */
  protected async sendAgain(): Promise<void> {
    const job = this.watch.job();
    if (!job || this.busy()) return;
    this.busy.set(true);
    this.againError.set(null);
    try {
      const fresh = await this.api.post<Job>(
        `/jobs/${job.id}/again`,
        {},
        { idempotencyKey: this.againKey },
      );
      void this.session.refreshJobs();
      await this.router.navigate(['/jobs', fresh.id]);
    } catch (problem) {
      this.againError.set(errorText(problem instanceof ApiError ? problem.code : 'generic'));
    } finally {
      this.busy.set(false);
    }
  }
}
