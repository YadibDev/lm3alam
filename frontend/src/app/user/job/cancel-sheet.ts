import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { Api, ApiError, newKey } from '../../base/api';
import { Job } from '../../base/types';
import { fr } from '../../texts/fr';
import { errorText, texts } from '../../texts/texts';

const OTHER = 'other';

/** "Annuler ma demande" / "Annuler ce travail" (rule 14: a reason once a maalem is chosen). */
@Component({
  selector: 'app-cancel-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="sheet" aria-labelledby="cancel-title" (close)="job.set(null)">
      @if (job(); as job) {
        <h2 id="cancel-title">{{ job.status === 'open' ? t.cancel.titleOpen : t.cancel.title }}</h2>
        @if (job.cancel_needs_reason) {
          <fieldset class="reasons">
            <legend class="strong">{{ t.cancel.why }}</legend>
            @for (reason of t.cancel.reasons; track $index) {
              <label class="check reason">
                <input
                  type="radio"
                  name="cancel-reason"
                  [checked]="choice() === sent[$index]"
                  (change)="choose(sent[$index])"
                />
                {{ reason }}
              </label>
            }
            <label class="check reason">
              <input
                type="radio"
                name="cancel-reason"
                [checked]="choice() === other"
                (change)="choose(other)"
              />
              {{ t.cancel.other }}
            </label>
            @if (choice() === other) {
              <div class="field">
                <label for="cancel-other" class="visually-hidden">{{ t.cancel.otherLabel }}</label>
                <input
                  id="cancel-other"
                  class="input"
                  dir="auto"
                  maxlength="200"
                  [placeholder]="t.cancel.otherLabel"
                  (input)="typed($event)"
                />
              </div>
            }
          </fieldset>
        } @else {
          <p class="muted">{{ t.cancel.openText }}</p>
        }
        @if (error()) {
          <p class="error-box" role="alert">{{ error() }}</p>
        }
        <div class="sheet-actions">
          <button type="button" class="btn danger" [disabled]="busy()" (click)="confirm()">
            {{ t.cancel.confirm }}
          </button>
          <button type="button" class="btn btn-ink-outline" (click)="dialog.close()">
            {{ t.cancel.keep }}
          </button>
        </div>
      }
    </dialog>
  `,
  styles: `
    .reasons {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 16px;
    }
    .reasons legend {
      margin-bottom: 6px;
    }
    .error-box {
      margin-top: 12px;
    }
    p.muted {
      margin-top: 8px;
    }
    .danger {
      min-height: var(--button);
      background: var(--red);
      color: var(--white);
      font-size: 17px;
    }
  `,
})
export class CancelSheet {
  readonly cancelled = output<Job>();

  protected readonly t = texts;
  /** The fixed reasons go to the server in French in both languages, so they read the same for everyone. */
  protected readonly sent = fr.cancel.reasons;
  protected readonly other = OTHER;
  protected readonly job = signal<Job | null>(null);
  protected readonly choice = signal<string | null>(null);
  protected readonly otherText = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  private readonly api = inject(Api);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private key = newKey();

  open(job: Job): void {
    this.job.set(job);
    this.choice.set(null);
    this.otherText.set('');
    this.error.set(null);
    this.key = newKey();
    this.dialog().nativeElement.showModal();
  }

  protected choose(reason: string): void {
    this.choice.set(reason);
    this.error.set(null);
  }

  protected typed(event: Event): void {
    this.otherText.set((event.target as HTMLInputElement).value);
  }

  protected async confirm(): Promise<void> {
    const job = this.job();
    if (!job || this.busy()) return;
    const reason = this.choice() === OTHER ? this.otherText().trim() : (this.choice() ?? '');
    if (job.cancel_needs_reason && !reason) {
      this.error.set(texts.cancel.reasonNeeded);
      return;
    }
    this.busy.set(true);
    try {
      const fresh = await this.api.post<Job>(
        `/jobs/${job.id}/cancel`,
        { reason, send_again: false },
        { idempotencyKey: this.key },
      );
      this.dialog().nativeElement.close();
      this.cancelled.emit(fresh);
    } catch (problem) {
      this.error.set(errorText(problem instanceof ApiError ? problem.code : 'generic'));
    } finally {
      this.busy.set(false);
    }
  }
}
