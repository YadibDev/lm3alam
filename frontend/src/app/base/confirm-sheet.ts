import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  signal,
  viewChild,
} from '@angular/core';

export interface Question {
  title: string;
  text?: string;
  yes: string;
  no: string;
  /** Red, for something the person cannot undo. */
  danger?: boolean;
}

/** A yes or no question in the look of the website: `if (await sheet.ask({...}))`. */
@Component({
  selector: 'app-confirm-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="sheet" [attr.aria-label]="title()" (close)="answer(false)">
      @if (question(); as question) {
        <h2>{{ question.title }}</h2>
        @if (question.text) {
          <p class="muted">{{ question.text }}</p>
        }
        <div class="sheet-actions">
          <button
            type="button"
            class="btn btn-main"
            [class.danger]="question.danger"
            (click)="answer(true)"
          >
            {{ question.yes }}
          </button>
          <button type="button" class="btn btn-ink-outline" (click)="answer(false)">
            {{ question.no }}
          </button>
        </div>
      }
    </dialog>
  `,
  styles: `
    p {
      margin-top: 8px;
    }
    .danger {
      background: var(--red);
    }
  `,
})
export class ConfirmSheet {
  protected readonly question = signal<Question | null>(null);
  protected readonly title = computed(() => this.question()?.title ?? null);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private done?: (yes: boolean) => void;

  ask(question: Question): Promise<boolean> {
    this.answer(false); // an older question
    this.question.set(question);
    this.dialog().nativeElement.showModal();
    return new Promise((done) => (this.done = done));
  }

  /** Escape closes the dialog: that is a no. */
  protected answer(yes: boolean): void {
    const done = this.done;
    this.done = undefined;
    if (this.dialog().nativeElement.open) this.dialog().nativeElement.close();
    this.question.set(null);
    done?.(yes);
  }
}
