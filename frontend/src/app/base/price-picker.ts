import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';

import { texts } from '../texts/texts';
import { Layout } from './layout';
import { Icon } from './icon';

const STEP = 10;

/**
 * The price tape: a yellow tape moves under a fixed pointer in the middle.
 * A short mark every 10 DH, a long mark and a number every 50 DH, a blue bar
 * on the lower edge for the usual price. The finger and the mouse pull the
 * tape; a real range input on top takes the keyboard and screen readers.
 */
@Component({
  selector: 'app-price-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <!-- The tape, its pointer and − / + read left to right in both languages, like a ruler. -->
    <div class="row" dir="ltr">
      <button
        type="button"
        class="step"
        [attr.aria-label]="t.price.minus"
        [disabled]="value() <= min()"
        (click)="add(-10)"
      >
        <app-icon name="minus" [size]="30" [stroke]="2.5" />
      </button>
      <span class="amount" dir="auto" aria-hidden="true">
        <span class="num big">{{ value() }}</span><span class="num dh">{{ t.price.dh }}</span>
      </span>
      <button
        type="button"
        class="step"
        [attr.aria-label]="t.price.plus"
        [disabled]="value() >= max()"
        (click)="add(10)"
      >
        <app-icon name="plus" [size]="30" [stroke]="2.5" />
      </button>
    </div>
    <div
      class="box"
      dir="ltr"
      [class.dragging]="dragging()"
      [style.--step]="scale() * 10 + 'px'"
      [style.--long]="scale() * 50 + 'px'"
      (pointerdown)="down($event)"
      (pointermove)="move($event)"
      (pointerup)="up($event)"
      (pointercancel)="up($event)"
      (lostpointercapture)="up($event)"
    >
      <div class="tape num" [style.width.px]="max() * scale()" [style.transform]="shift()">
        <div class="end"></div>
        <div class="ticks"></div>
        @for (mark of marks(); track mark) {
          <span class="mark" [style.left.px]="mark * scale() - 60">{{ mark }}</span>
        }
        @if (usual(); as usual) {
          <div
            class="usual"
            [style.left.px]="usual.low * scale()"
            [style.width.px]="(usual.high - usual.low) * scale()"
          ></div>
        }
      </div>
      <svg
        class="pointer"
        viewBox="0 0 28 92"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        <path d="M0 0h28L16 14v18h-4V14z" />
        <path d="M4 92h20L14 80z" />
      </svg>
      <input
        #range
        type="range"
        [min]="min()"
        [max]="max()"
        step="10"
        [value]="value()"
        [attr.aria-label]="t.price.label"
        [attr.aria-valuetext]="t.price.valueText(value())"
        (input)="typed($event)"
      />
    </div>
    @if (legend() && usual()) {
      <p class="legend"><span class="swatch"></span>{{ legend() }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 var(--side) 14px;
    }
    .step {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 60px;
      height: 60px;
      border: 2px solid var(--blue);
      border-radius: var(--radius);
      background: var(--white);
      color: var(--blue);
    }
    .step:disabled {
      border-color: var(--line);
      color: var(--steel);
    }
    .amount {
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .big {
      font-size: var(--big, 80px); /* smaller in a narrow box */
      line-height: 77px;
    }
    .dh {
      font-size: 34px;
      line-height: 33px;
    }
    .box {
      position: relative;
      height: 92px;
      overflow: hidden;
      cursor: grab;
      touch-action: pan-y;
      user-select: none;
      -webkit-user-select: none;
    }
    .box.dragging {
      cursor: grabbing;
    }
    .box:has(input:focus-visible) {
      outline: 3px solid var(--blue);
      outline-offset: -3px;
    }
    .tape {
      position: absolute;
      inset: 0 auto 0 50%;
      background: var(--tape);
      font-size: 30px;
      line-height: 30px;
      transition: transform 0.15s ease-out;
    }
    .dragging .tape {
      transition: none;
    }
    .end {
      position: absolute;
      left: -10px;
      top: -2px;
      width: 12px;
      height: calc(100% + 4px);
      background: var(--steel);
    }
    .ticks {
      position: absolute;
      inset: 0 0 auto -1px;
      height: 30%;
      background:
        repeating-linear-gradient(90deg, var(--ink) 0 3px, transparent 3px var(--long)) 0 0 / 100%
          100% no-repeat,
        repeating-linear-gradient(90deg, var(--ink) 0 2px, transparent 2px var(--step)) 0 0 / 100%
          50% no-repeat;
    }
    .mark {
      position: absolute;
      top: 37%;
      width: 120px;
      text-align: center;
    }
    .usual {
      position: absolute;
      bottom: 0;
      height: 13%;
      background: var(--blue);
    }
    .pointer {
      position: absolute;
      top: 0;
      left: 50%;
      height: 100%;
      transform: translateX(-50%);
      fill: var(--blue);
      pointer-events: none;
    }
    input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      pointer-events: none;
    }
    .legend {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px var(--side) 0;
      font-size: 14px;
      line-height: 20px;
    }
    .swatch {
      flex-shrink: 0;
      width: 28px;
      height: 12px;
      background: var(--blue);
    }
    @media (min-width: 1024px) {
      .row {
        justify-content: center;
        gap: 40px;
      }
      .amount {
        justify-content: center;
        min-width: 200px;
      }
      .big {
        font-size: 96px;
        line-height: 92px;
      }
      .dh {
        font-size: 40px;
        line-height: 38px;
      }
      .box {
        height: 96px;
      }
      .tape {
        font-size: 32px;
        line-height: 32px;
      }
    }
  `,
})
export class PricePicker {
  readonly value = model.required<number>();
  readonly min = input(20);
  readonly max = input(1000);
  readonly usual = input<{ low: number; high: number } | null>(null);
  /** The text next to the blue mark, for example "Prix habituel pour une fuite : 100 à 200 DH". */
  readonly legend = input<string | null>(null);

  protected readonly t = texts;
  private readonly layout = inject(Layout);
  private readonly range = viewChild.required<ElementRef<HTMLInputElement>>('range');

  protected readonly scale = computed(() => (this.layout.desktop() ? 1.9 : 1.6));
  protected readonly marks = computed(() => {
    const marks: number[] = [];
    for (let mark = 50; mark <= this.max(); mark += 50) marks.push(mark);
    return marks;
  });

  protected readonly dragging = signal(false);
  /** Where the tape is while the finger pulls it (between two marks). */
  private readonly pulled = signal<number | null>(null);
  protected readonly shift = computed(
    () => `translateX(${-(this.pulled() ?? this.value()) * this.scale()}px)`,
  );

  private pointerId: number | null = null;
  private startX = 0;
  private startValue = 0;

  protected add(delta: number): void {
    this.value.set(this.clamp(this.value() + delta));
  }

  protected typed(event: Event): void {
    this.value.set(this.clamp(Number((event.target as HTMLInputElement).value)));
  }

  protected down(event: PointerEvent): void {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    this.pointerId = event.pointerId;
    this.startX = event.clientX;
    this.startValue = this.value();
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    this.range().nativeElement.focus({ preventScroll: true });
    this.dragging.set(true);
    this.pulled.set(this.startValue);
    event.preventDefault();
  }

  protected move(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId) return;
    // The tape follows the finger: pulling it to the left shows bigger prices.
    const position = Math.min(
      this.max(),
      Math.max(this.min(), this.startValue - (event.clientX - this.startX) / this.scale()),
    );
    this.pulled.set(position);
    const price = this.clamp(position);
    if (price !== this.value()) this.value.set(price);
  }

  protected up(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.dragging.set(false);
    this.pulled.set(null); // the tape snaps to the price
  }

  private clamp(price: number): number {
    const rounded = Math.round(price / STEP) * STEP;
    return Math.min(this.max(), Math.max(this.min(), rounded));
  }
}
