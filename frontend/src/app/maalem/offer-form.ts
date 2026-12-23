import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';

import { PricePicker } from '../base/price-picker';
import { texts } from '../texts/texts';
import { codeOf, MaalemStore } from './maalem-store';
import { JobDetail, MyOffer } from './types';
import { problemText, words } from './words';

type Choice = 'accept' | 'mine' | 'visit';

const ETAS = [10, 15, 30, 45];
const VISIT = 50;
const FIXED = 100;

/** The price and the minutes of an offer, new or changed. The customer answers later. */
@Component({
  selector: 'app-offer-form',
  imports: [PricePicker],
  template: `
    <div class="choices" role="group" [attr.aria-label]="words().howPrice">
      @for (option of options(); track option.choice) {
        <button
          type="button"
          [attr.aria-pressed]="choice() === option.choice"
          (click)="choice.set(option.choice)"
        >
          {{ option.text }}
        </button>
      }
    </div>

    @switch (choice()) {
      @case ('accept') {
        <p class="big-price given">
          <span class="num">{{ amount() }}</span><span class="num dh">{{ t.price.dh }}</span>
        </p>
      }
      @case ('mine') {
        <app-price-picker [(value)]="mine" />
      }
      @case ('visit') {
        <app-price-picker [(value)]="visit" />
      }
    }
    <p class="small muted pad">
      {{ choice() === 'visit' ? words().visitText : words().fixedText }}
    </p>
    @if (choice() !== 'visit') {
      <label class="check pad">
        <input type="checkbox" [checked]="parts()" (change)="parts.set(!parts())" />
        {{ words().parts }}
      </label>
    }

    <div class="foot">
      <div class="when">
        <h2 id="eta-title">{{ words().arrive }}</h2>
        <div class="etas" role="group" aria-labelledby="eta-title">
          @for (minutes of etas; track minutes) {
            <button
              type="button"
              [attr.aria-pressed]="eta() === minutes"
              (click)="eta.set(minutes)"
            >
              <span class="num">{{ minutes }}</span>
              <span class="num unit">{{ words().min(minutes) }}</span>
            </button>
          }
        </div>
      </div>
      <div class="send">
        @if (error()) {
          <p class="error-box" role="alert">{{ error() }}</p>
        }
        <button type="button" class="btn btn-main" [disabled]="busy()" (click)="send()">
          {{ busy() ? words().sending : sendText() }}
        </button>
        @if (waiting()) {
          <button type="button" class="btn full" (click)="kept.emit()">{{ words().keep }}</button>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      flex-direction: column;
    }
    .choices,
    .etas {
      display: flex;
      gap: 8px;
    }
    .choices {
      padding: 0 var(--side) 24px;
    }
    .choices button,
    .etas button {
      flex: 1 1 0;
      min-width: 0;
      min-height: 52px;
      padding: 6px 8px;
      border: 2px solid var(--line);
      border-radius: var(--radius);
      background: var(--white);
      font-weight: 600;
      line-height: 21px;
    }
    [aria-pressed='true'] {
      border-color: var(--ink) !important;
      background: #ffefc4 !important;
    }
    .etas .num {
      font-size: 29px;
      line-height: 34px;
    }
    .etas .unit {
      margin-inline-start: 3px;
      font-size: 20px;
    }
    @media (max-width: 349px) {
      .etas .unit {
        font-size: 15px;
      }
    }
    /* the Arabic word is long: it goes under the number */
    :host-context([lang='ar']) .etas .unit {
      display: block;
      margin: 0;
      font-size: 14px;
      line-height: 20px;
    }
    .given {
      justify-content: center;
      padding: 4px 0 14px;
      font-size: 80px;
      line-height: 77px;
    }
    .dh {
      font-size: 34px;
    }
    .pad {
      padding: 10px var(--side) 0;
    }
    h2 {
      margin-bottom: 10px;
      font-size: 17px;
      font-weight: 600;
    }
    .foot {
      display: flex;
      flex: 1;
      flex-direction: column;
      justify-content: space-between;
      gap: 24px;
      padding-top: 20px;
    }
    .when {
      padding: 0 var(--side);
    }
    .send {
      display: grid;
      gap: 8px;
      padding: 12px var(--side) calc(24px + env(safe-area-inset-bottom));
      border-top: 1px solid var(--line);
      background: var(--white);
    }
    @media (max-width: 1023px) {
      .send {
        padding-inline-end: 124px; /* Bouch3ayb stands here */
      }
    }
    @media (min-width: 1024px) {
      .foot {
        flex: none;
        flex-direction: row;
        flex-wrap: wrap;
        align-items: flex-end;
        padding: 20px 28px 28px;
      }
      .when {
        flex: 1 1 360px;
        padding: 0;
      }
      .send {
        flex: 1 1 260px;
        padding: 0;
        border: 0;
      }
    }
  `,
})
export class OfferForm {
  readonly job = input.required<JobDetail>();
  /** The offer to change, or null for a new one. */
  readonly waiting = input<MyOffer | null>(null);
  readonly sent = output<void>();
  readonly kept = output<void>();

  protected readonly t = texts;
  protected readonly words = words;
  protected readonly etas = ETAS;
  private readonly store = inject(MaalemStore);

  protected readonly options = computed(() => {
    const given = this.job().customer_price;
    const options: { choice: Choice; text: string }[] = [
      { choice: 'mine', text: words().myPrice },
      { choice: 'visit', text: words().visitPrice },
    ];
    if (given !== null) options.unshift({ choice: 'accept', text: words().accept(given) });
    return options;
  });

  // The page asks the server again every few seconds: what the maalem chose must stay,
  // so these start again only for another job.
  private readonly jobId = computed(() => this.job().id);
  private readonly start = <T>(value: () => T) =>
    linkedSignal<number, T>({
      source: this.jobId,
      computation: (id, before) => (before?.source === id ? before.value : value()),
    });
  protected readonly choice = this.start<Choice>(() =>
    this.waiting()?.kind === 'fixed' ? 'mine' : 'visit',
  );
  protected readonly visit = this.start(() =>
    this.waiting()?.kind === 'visit' ? this.waiting()!.amount : VISIT,
  );
  protected readonly mine = this.start(() =>
    this.waiting()?.kind === 'fixed'
      ? this.waiting()!.amount
      : (this.job().customer_price ?? FIXED),
  );
  protected readonly parts = this.start(() => this.waiting()?.parts_included ?? false);
  protected readonly eta = this.start(() => this.waiting()?.eta_minutes ?? 15);

  protected readonly amount = computed(() => {
    if (this.choice() === 'visit') return this.visit();
    return this.choice() === 'accept' ? (this.job().customer_price ?? this.mine()) : this.mine();
  });
  protected readonly sendText = computed(() =>
    this.choice() === 'visit' ? words().sendVisit(this.amount()) : words().sendFixed(this.amount()),
  );
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async send(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const kind = this.choice() === 'visit' ? 'visit' : 'fixed';
    try {
      await this.store.sendOffer(
        this.job().id,
        {
          kind,
          amount: this.amount(),
          parts_included: kind === 'fixed' && this.parts(),
          eta_minutes: this.eta(),
        },
        this.waiting(),
      );
      this.sent.emit();
    } catch (problem) {
      this.error.set(problemText(codeOf(problem)));
    } finally {
      this.busy.set(false);
    }
  }
}
