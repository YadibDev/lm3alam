import { Component, computed, inject, input, output, signal, viewChild } from '@angular/core';

import { ConfirmSheet, Question } from '../base/confirm-sheet';
import { PricePicker } from '../base/price-picker';
import { codeOf, MaalemStore } from './maalem-store';
import { JobDetail } from './types';
import { problemText, words } from './words';

const PRICE = 150;

/**
 * What the chosen maalem does, one step after the other: arrive, send the final price,
 * start, finish; or cancel before the start. The server decides if the step is allowed.
 */
@Component({
  selector: 'app-job-work',
  imports: [ConfirmSheet, PricePicker],
  template: `
    @if (pricing()) {
      <form (submit)="$event.preventDefault(); sendPrice()">
        <h3>{{ words().finalPrice }}</h3>
        <app-price-picker [value]="price()" (valueChange)="amount.set($event)" />
        <label class="check">
          <input type="checkbox" [checked]="withParts()" (change)="parts.set(!withParts())" />
          {{ words().parts }}
        </label>
        <div class="field reason">
          <label for="reason" class="field-label">{{ words().why }}</label>
          <textarea
            id="reason"
            class="input"
            dir="auto"
            rows="2"
            maxlength="300"
            [placeholder]="words().whyExample"
            [value]="reason()"
            (input)="reason.set($any($event.target).value)"
          ></textarea>
        </div>
        @if (error()) {
          <p class="error-box" role="alert">{{ error() }}</p>
        }
        <button type="submit" class="btn btn-main" [disabled]="busy()">
          {{ words().sendPrice(price()) }}
        </button>
        @if (changing()) {
          <button type="button" class="btn full" (click)="changing.set(false)">
            {{ words().keepPrice }}
          </button>
        }
      </form>
    } @else {
      @if (work()?.pending_price; as pending) {
        <p class="info-box" role="status">{{ words().priceWaits(pending.amount) }}</p>
      }
      @if (error()) {
        <p class="error-box" role="alert">{{ error() }}</p>
      }
      @if (work()?.pending_price) {
        <button type="button" class="btn btn-ink-outline" [disabled]="busy()" (click)="takeBack()">
          {{ words().takePriceBack }}
        </button>
      } @else {
        @switch (job().status) {
          @case ('assigned') {
            <button type="button" class="btn btn-main" [disabled]="busy()" (click)="arrived()">
              {{ words().iArrived }}
            </button>
          }
          @case ('arrived') {
            <button type="button" class="btn btn-main" [disabled]="busy()" (click)="start()">
              {{ words().startWork }}
            </button>
          }
          @case ('working') {
            <button type="button" class="btn btn-main" [disabled]="busy()" (click)="finish()">
              {{ words().finishWork }}
            </button>
          }
        }
        @if (job().status !== 'assigned') {
          <button type="button" class="btn btn-ink-outline" (click)="changing.set(true)">
            {{ words().changePrice }}
          </button>
        }
      }
    }
    @if (job().status !== 'working') {
      <button type="button" class="btn btn-red" [disabled]="busy()" (click)="cancel()">
        {{ words().cancelWork }}
      </button>
    }
    <app-confirm-sheet />
  `,
  styles: `
    :host,
    form {
      display: grid;
      gap: 10px;
    }
    :host {
      margin-top: auto;
      padding: 16px var(--side) calc(20px + env(safe-area-inset-bottom));
      border-top: 1px solid var(--line);
      background: var(--white);
    }
    h3 {
      font-size: 19px;
      line-height: 28px;
      font-weight: 600;
    }
    app-price-picker {
      margin-inline: calc(-1 * var(--side));
    }
    @media (max-width: 1023px) {
      :host {
        padding-bottom: 130px; /* Bouch3ayb stands here */
      }
    }
    @media (min-width: 1024px) {
      .btn {
        justify-self: start;
        width: auto;
        min-width: 280px;
      }
    }
  `,
})
export class JobWork {
  readonly job = input.required<JobDetail>();
  /** The answer of the server after a step. */
  readonly moved = output<JobDetail>();

  protected readonly words = words;
  private readonly store = inject(MaalemStore);
  private readonly sheet = viewChild.required(ConfirmSheet);

  protected readonly work = computed(() => this.job().work);
  protected readonly changing = signal(false);
  /** A visit has no price for the work yet: the form is the next step. */
  protected readonly pricing = computed(() => {
    const { status } = this.job();
    if (this.work()?.pending_price) return false;
    return this.changing() || (status === 'arrived' && this.work()?.agreed_price === null);
  });
  /** null until the maalem changes them. */
  protected readonly amount = signal<number | null>(null);
  protected readonly parts = signal<boolean | null>(null);
  protected readonly reason = signal('');
  protected readonly price = computed(
    () => this.amount() ?? this.work()?.agreed_price ?? this.job().customer_price ?? PRICE,
  );
  protected readonly withParts = computed(
    () => this.parts() ?? this.work()?.parts_included ?? false,
  );
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected arrived(): Promise<void> {
    return this.step('arrived');
  }

  protected start(): Promise<void> {
    return this.step('start');
  }

  protected finish(): Promise<void> {
    return this.step('finish', {
      title: words().finishSure,
      text: words().finishText(this.work()?.agreed_price ?? 0),
      yes: words().finishYes,
      no: words().notYet,
    });
  }

  protected cancel(): Promise<void> {
    return this.step('cancel', {
      title: words().cancelSure,
      text: words().cancelText,
      yes: words().cancelYes,
      no: words().cancelNo,
      danger: true,
    });
  }

  private async step(
    step: 'arrived' | 'start' | 'finish' | 'cancel',
    question?: Question,
  ): Promise<void> {
    if (question && !(await this.sheet().ask(question))) return;
    await this.send(() => this.store.work(this.job().id, step));
  }

  protected takeBack(): Promise<void> {
    return this.send(() => this.store.takePriceBack(this.job().id));
  }

  protected async sendPrice(): Promise<void> {
    const price = {
      amount: this.price(),
      parts_included: this.withParts(),
      reason: this.reason().trim(),
    };
    await this.send(() => this.store.sendPrice(this.job().id, price));
    if (this.error()) return;
    this.changing.set(false);
    this.amount.set(null);
    this.parts.set(null);
    this.reason.set('');
  }

  private async send(request: () => Promise<JobDetail>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      this.moved.emit(await request());
    } catch (problem) {
      this.error.set(problemText(codeOf(problem)));
    } finally {
      this.busy.set(false);
    }
  }
}
