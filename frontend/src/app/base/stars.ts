import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

import { texts } from '../texts/texts';

const STAR = 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z';

/**
 * Five stars. To choose a note they are real radio buttons (arrows and screen readers work);
 * with `readonly` they only show a note.
 */
@Component({
  selector: 'app-stars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (readonly()) {
      <span class="stars still" role="img" [attr.aria-label]="t.offers.stars(value())">
        @for (n of five; track n) {
          <svg
            [attr.width]="size()"
            [attr.height]="size()"
            viewBox="0 0 24 24"
            aria-hidden="true"
            [class.on]="n <= value()"
          >
            <path [attr.d]="star" />
          </svg>
        }
      </span>
    } @else {
      <fieldset class="stars">
        <legend class="visually-hidden">{{ label() }}</legend>
        @for (n of five; track n) {
          <label class="star" [class.on]="n <= value()">
            <input
              type="radio"
              class="visually-hidden"
              [name]="name()"
              [value]="n"
              [checked]="value() === n"
              (change)="value.set(n)"
            />
            <svg
              [attr.width]="size()"
              [attr.height]="size()"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path [attr.d]="star" />
            </svg>
            <span class="visually-hidden">{{ t.finish.star(n) }}</span>
          </label>
        }
      </fieldset>
    }
  `,
  styles: `
    .stars {
      display: flex;
      gap: 4px;
    }
    fieldset.stars {
      justify-content: space-between;
      max-width: 360px;
    }
    .still {
      gap: 2px;
    }
    .star {
      display: flex;
      align-items: center;
      justify-content: center;
      min-width: 56px;
      min-height: 56px;
      cursor: pointer;
    }
    .star:has(input:focus-visible) {
      outline: 3px solid var(--blue);
      outline-offset: 2px;
      border-radius: var(--radius);
    }
    path {
      fill: var(--white);
      stroke: var(--steel);
      stroke-width: 1.8;
      stroke-linejoin: round;
    }
    .on path {
      fill: var(--tape);
      stroke: #9a6a00;
    }
  `,
})
export class Stars {
  readonly value = model(0);
  readonly readonly = input(false);
  readonly label = input<string>(texts.finish.starsLabel);
  readonly name = input('stars');
  readonly size = input(44);
  protected readonly t = texts;
  protected readonly star = STAR;
  protected readonly five = [1, 2, 3, 4, 5];
}
