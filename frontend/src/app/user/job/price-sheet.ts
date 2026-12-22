import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { Api, ApiError } from '../../base/api';
import { PricePicker } from '../../base/price-picker';
import { Job } from '../../base/types';
import { errorText, problemA, texts } from '../../texts/texts';

/** "Modifier": a new price for an open job, 3 times at most (rule 8). */
@Component({
  selector: 'app-price-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PricePicker],
  template: `
    <dialog #dialog class="sheet wide-sheet" aria-labelledby="price-title" (close)="job.set(null)">
      @if (job(); as job) {
        <h2 id="price-title">{{ t.priceEdit.title }}</h2>
        @if (job.price_changes_left > 0) {
          <p class="muted">{{ t.priceEdit.left(job.price_changes_left) }}</p>
          <app-price-picker
            class="picker"
            [(value)]="price"
            [usual]="job.usual_price"
            [legend]="legend()"
          />
        } @else {
          <p class="error-box" role="alert">{{ t.errors.price_limit }}</p>
        }
        @if (error()) {
          <p class="error-box" role="alert">{{ error() }}</p>
        }
        <div class="sheet-actions">
          @if (job.price_changes_left > 0) {
            <button type="button" class="btn btn-main" [disabled]="busy()" (click)="save()">
              {{ t.priceEdit.save(price()) }}
            </button>
          }
          <button type="button" class="btn btn-ink-outline" (click)="dialog.close()">
            {{ t.priceEdit.close }}
          </button>
        </div>
      }
    </dialog>
  `,
  styles: `
    .picker {
      margin: 16px calc(-1 * var(--side)) 0;
    }
    .error-box {
      margin-top: 12px;
    }
    @media (min-width: 1024px) {
      .picker {
        margin-inline: -28px;
      }
    }
  `,
})
export class PriceSheet {
  readonly changed = output<Job>();

  protected readonly t = texts;
  protected readonly job = signal<Job | null>(null);
  protected readonly price = signal(100);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly legend = computed(() => {
    const job = this.job();
    return job?.usual_price
      ? texts.price.usual(problemA(job.problem.id), job.usual_price.low, job.usual_price.high)
      : null;
  });

  private readonly api = inject(Api);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(job: Job): void {
    const usual = job.usual_price;
    this.price.set(
      job.customer_price ?? (usual ? Math.round((usual.low + usual.high) / 20) * 10 : 100),
    );
    this.error.set(null);
    this.job.set(job);
    this.dialog().nativeElement.showModal();
  }

  protected async save(): Promise<void> {
    const job = this.job();
    if (!job || this.busy()) return;
    if (this.price() === job.customer_price) {
      this.dialog().nativeElement.close();
      return;
    }
    this.busy.set(true);
    try {
      const fresh = await this.api.patch<Job>(`/jobs/${job.id}`, { customer_price: this.price() });
      this.dialog().nativeElement.close();
      this.changed.emit(fresh);
    } catch (problem) {
      this.error.set(errorText(problem instanceof ApiError ? problem.code : 'generic'));
    } finally {
      this.busy.set(false);
    }
  }
}
