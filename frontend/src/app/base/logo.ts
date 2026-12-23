import { ChangeDetectionStrategy, Component } from '@angular/core';

import { texts } from '../texts/texts';

/**
 * The logo (design/logo/): the tape measure with the "m", the name, and the tape that comes out of
 * the case and runs under the name. It grows with the font size around it, and it does not turn in
 * Arabic: it is a drawing.
 */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { dir: 'ltr' },
  template: `
    <svg class="case" viewBox="9 12 36 38" aria-hidden="true">
      <path class="body" d="M9 46V30a18 18 0 0 1 36 0v16a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z" />
      <circle class="window" cx="27" cy="30" r="11" />
      <path class="m" d="M21 33.5V29a3 3 0 0 1 6 0v4.5M27 29a3 3 0 0 1 6 0v4.5" />
    </svg>
    <span class="word">{{ t.brand }}<span class="tape" aria-hidden="true"></span></span>
  `,
  styles: `
    /* its own colours on every page (the maalem side turns --blue into ink) */
    :host {
      --logo-blue: #1e46b8;
      --logo-tape: #ffc21a;
      --logo-ink: #0f1b3d;
      display: inline-flex;
      align-items: flex-end;
      gap: 0.2em;
    }
    .case {
      position: relative;
      z-index: 1; /* over the start of the tape */
      flex-shrink: 0;
      width: 1.06em;
      height: 1.12em;
    }
    .body {
      fill: var(--logo-blue);
    }
    .window {
      fill: var(--logo-tape);
    }
    .m {
      fill: none;
      stroke: var(--logo-ink);
      stroke-width: 2.6;
      stroke-linecap: round;
    }
    .word {
      display: flex;
      flex-direction: column;
      line-height: 1;
    }
    /* comes out from under the case, a mark every 0.12em, a longer one every 0.48em, then the hook */
    .tape {
      position: relative;
      height: 0.235em;
      margin-block-start: 0.06em;
      margin-inline: -0.5em -0.12em;
      border: 1px solid var(--logo-ink);
      background:
        repeating-linear-gradient(to right, var(--logo-ink) 0 1px, transparent 1px 0.12em) 0 0 /
          100% 45% no-repeat,
        repeating-linear-gradient(to right, var(--logo-ink) 0 1px, transparent 1px 0.48em) 0 0 /
          100% 70% no-repeat,
        var(--logo-tape);
    }
    /* where a phone has no room for the name beside the rest (the page asks with this class) */
    @media (max-width: 419px) {
      :host(.case-on-phone) .word {
        display: none;
      }
    }
    .tape::after {
      content: '';
      position: absolute;
      inset-block: -0.1em -0.07em;
      inset-inline-end: -0.1em;
      width: 0.1em;
      border-radius: 1px;
      background: var(--logo-ink);
    }
  `,
})
export class Logo {
  protected readonly t = texts;
}
