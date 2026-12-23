import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { texts } from '../texts/texts';

/** The step of a job status: the customer's job page and the maalem's job panel show the same four. */
export const STEP_OF: Readonly<Record<string, number>> = {
  assigned: 0,
  arrived: 1,
  working: 2,
  finished: 3,
  closed: 4, // all done
};

/** "En route", "Sur place", "Travail", "Terminé", with the current one marked. */
@Component({
  selector: 'app-job-steps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="steps" [attr.aria-label]="t.job.stepsLabel">
      @for (label of t.job.steps; track label; let i = $index) {
        <li
          class="step"
          [class.done]="i < step()"
          [class.now]="i === step()"
          [attr.aria-current]="i === step() ? 'step' : null"
        >
          <span class="dot-row">
            <span class="line" [class.hide]="i === 0"></span>
            <span class="dot num">{{ i + 1 }}</span>
            <span class="line" [class.hide]="i === 3"></span>
          </span>
          {{ label }}
        </li>
      }
    </ol>
  `,
  styles: `
    :host {
      display: block;
    }
    .steps {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      list-style: none;
    }
    .step {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      color: var(--muted);
      font-size: 14px;
      line-height: 20px;
    }
    .dot-row {
      display: flex;
      align-items: center;
      align-self: stretch;
    }
    .line {
      flex: 1;
      height: 3px;
      background: var(--steel);
    }
    .done .line,
    .now .line:first-child {
      background: var(--blue);
    }
    .step .line.hide {
      background: transparent;
    }
    .dot {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border: 2px solid var(--steel);
      border-radius: 50%;
      background: var(--white);
      font-size: 20px;
      line-height: 20px;
    }
    .now {
      color: var(--ink);
      font-weight: 600;
    }
    .now .dot {
      border-color: var(--blue);
      background: var(--blue);
      color: var(--white);
    }
    .done .dot {
      border-color: var(--blue);
      background: var(--blue-soft);
      color: var(--blue);
    }
  `,
})
export class JobSteps {
  /** 0 to 3, the current step; 4 when all are done. */
  readonly step = input.required<number>();
  protected readonly t = texts;
}
