import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

// The four trades and Bouch3ayb, drawn like design/icons/*.svg.
// A closed trade is drawn in grey.

@Component({
  selector: 'app-trade-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.width]="size()"
      [attr.height]="size()"
      viewBox="0 0 80 80"
      fill="none"
      [attr.stroke]="stroke()"
      stroke-width="4.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      @switch (trade()) {
        @case ('plumber') {
          <path d="M26 10h24M38 10v14M10 18v28M10 24h34c12 0 21 8 21 20v6H50v-5c0-5-3-7-8-7H10" />
          <path
            d="M57.5 58c4 5 6.500 8.500 6.500 12a6.500 6.500 0 0 1-13 0c0-3.500 2.500-7 6.500-12z"
            [attr.fill]="fill()"
            stroke="none"
          />
        }
        @case ('electrician') {
          <path d="M28 8v16M48 8v16" />
          <path d="M18 24h40v10a20 20 0 0 1-40 0z" [attr.fill]="fill()" />
          <path d="M38 54v8c0 7 5 10 12 10h18" />
        }
        @case ('carpenter') {
          <path d="M30 24l44 10v8l-5.500 6-5.500-6-5.500 6-5.500-6-5.500 6-5.500-6-5.500 6-5.500-6" />
          <path
            fill-rule="evenodd"
            d="M30 18H18A10 10 0 0 0 8 28v16a10 10 0 0 0 10 10h12zM21 30a3.500 3.500 0 0 0-3.500 3.500v5a3.500 3.500 0 0 0 3.500 3.500z"
            [attr.fill]="fill()"
          />
        }
        @default {
          <path
            transform="scale(3.200) translate(.5 .5)"
            stroke-width="1.450"
            d="M14.700 6.300a1 1 0 0 0 0 1.400l1.600 1.600a1 1 0 0 0 1.400 0l3.770-3.770a6 6 0 0 1-7.940 7.940l-6.910 6.910a2.120 2.120 0 0 1-3-3l6.910-6.910a6 6 0 0 1 7.940-7.940l-3.760 3.760z"
          />
          <path d="M62 52l7 4v8l-7 4-7-4v-8z" [attr.fill]="fill()" />
        }
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
      flex-shrink: 0;
    }
    svg {
      display: block;
    }
  `,
})
export class TradeIcon {
  readonly trade = input.required<string>();
  readonly closed = input(false);
  readonly size = input(80);
  protected readonly stroke = computed(() => (this.closed() ? '#7C889C' : '#0F1B3D'));
  protected readonly fill = computed(() => (this.closed() ? '#A9B5C6' : '#1E46B8'));
}

@Component({
  selector: 'app-bouch3ayb-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg [attr.width]="width()" [attr.height]="height()" viewBox="8 6 74 82" aria-hidden="true">
      <path d="M10 82V43C10 22 25 8 45 8s35 14 35 35v39a5 5 0 0 1-5 5H15a5 5 0 0 1-5-5z" fill="#1E46B8" />
      <circle cx="45" cy="43" r="27" fill="#FFC21A" />
      <circle cx="35" cy="37" r="3.6" fill="#0F1B3D" />
      <circle cx="55" cy="37" r="3.6" fill="#0F1B3D" />
      <path
        d="M45 47.5c-3.5-4-9.5-4-13-.5-2.5 2.5-5.5 3.8-9 2.5 1.5 6.5 8 9.5 14 7.8 3.5-1 6-3 8-5.3 2 2.3 4.5 4.3 8 5.3 6 1.7 12.5-1.3 14-7.8-3.5 1.3-6.5 0-9-2.5-3.5-3.5-9.5-3.5-13 .5z"
        fill="#0F1B3D"
      />
    </svg>
  `,
  styles: `
    :host {
      display: block;
      flex-shrink: 0;
    }
    svg {
      display: block;
    }
  `,
})
export class Bouch3aybIcon {
  readonly width = input(44);
  protected readonly height = computed(() => Math.round((this.width() * 82) / 74));
}

/** A person's round photo, or the first letter of the name. */
@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (url()) {
      <img [src]="url()" [alt]="alt()" [width]="size()" [height]="size()" />
    } @else {
      <span [attr.aria-label]="alt() || null" [attr.role]="alt() ? 'img' : null">{{ letter() }}</span>
    }
  `,
  styles: `
    :host {
      display: block;
      flex-shrink: 0;
      overflow: hidden;
      border-radius: 50%;
      background: var(--strip);
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
    span {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
      font-weight: 600;
      color: var(--muted);
    }
  `,
  host: {
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
    '[style.font-size.px]': 'size() * 0.42',
  },
})
export class Avatar {
  readonly url = input<string | null>(null);
  readonly name = input('');
  readonly size = input(40);
  /** Empty when the name is written next to the photo. */
  readonly label = input<string | null>(null);
  protected readonly letter = computed(() => this.name().trim().charAt(0).toUpperCase());
  protected readonly alt = computed(() => this.label() ?? '');
}
