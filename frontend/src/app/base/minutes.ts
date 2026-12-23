import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

import { texts } from '../texts/texts';

/** A time in big numbers: "15 min". The Arabic word is long and tall, so it is written smaller. */
@Component({
  selector: 'app-minutes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `{{ parts()[0] }} <span class="unit">{{ parts()[1] }}</span>`,
  styles: `
    :host-context([lang='ar']) .unit {
      font-family: var(--font-text, inherit);
      font-size: max(0.45em, 15px);
      font-weight: 600;
    }
  `,
})
export class Minutes {
  readonly n = input.required<number>();
  protected readonly parts = computed(() => texts.sent.minutes(this.n()).split(' '));
}
