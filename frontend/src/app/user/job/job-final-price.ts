import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api, ApiError } from '../../base/api';
import { Header } from '../../base/header';
import { Icon } from '../../base/icon';
import { Avatar } from '../../base/icons';
import { Layout } from '../../base/layout';
import { Job } from '../../base/types';
import { errorText, texts } from '../../texts/texts';

/** A final price (after a visit) or a new price to accept or refuse (rules 9, 11, 12, 13). */
@Component({
  selector: 'app-job-final-price',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Header, Icon, Avatar],
  template: `
    @let job = this.job();
    @let price = job.pending_price!;
    <div class="page" [class.desk]="layout.desktop()">
      @if (layout.desktop()) {
        <app-header active="jobs" />
      }
      <div class="body">
        @if (layout.desktop()) {
          <section class="price-block giant" [attr.aria-label]="t.price.label">
            <span class="ruler-marks" aria-hidden="true"></span>
            <span class="big-price"
              ><span class="num amount">{{ price.amount }}</span
              ><span class="num dh">{{ t.price.dh }}</span></span
            >
          </section>
        }
        <main class="panel">
          <header class="who">
            @if (layout.desktop()) {
              <app-avatar [url]="job.maalem?.photo_url ?? null" [name]="name()" [size]="56" />
            } @else {
              <a routerLink="/home" class="back" [attr.aria-label]="t.header.back"
                ><app-icon name="chevron-left" [size]="28"
              /></a>
            }
            <span class="grow step-title">{{ t.job.hereTitle(name()) }}</span>
            @if (job.maalem?.phone; as phone) {
              <a class="round" [href]="'tel:' + phone" [attr.aria-label]="t.job.call(name())"
                ><app-icon name="phone" [size]="24"
              /></a>
            }
          </header>
          <h1 class="page-title title">
            {{ visit() ? t.finalPrice.title : t.finalPrice.changeTitle }}
          </h1>
          @if (!layout.desktop()) {
            <div class="price-block yellow">
              <span class="ruler-marks" aria-hidden="true"></span>
              <span class="big-price"
                ><span class="num amount">{{ price.amount }}</span
                ><span class="num dh">{{ t.price.dh }}</span></span
              >
            </div>
          }
          <ul class="checks">
            <li>
              <app-icon name="check" [size]="24" [stroke]="2.5" class="green" />
              {{ price.parts_included ? t.finalPrice.withParts : t.finalPrice.withoutParts }}
            </li>
            @if (visit()) {
              <li>
                <app-icon name="check" [size]="24" [stroke]="2.5" class="green" />{{
                  t.finalPrice.visitIncluded(job.visit_price!)
                }}
              </li>
            } @else if (job.agreed_price !== null) {
              <li class="muted">
                <app-icon name="info" [size]="24" />{{ t.finalPrice.oldPrice(job.agreed_price) }}
              </li>
            }
          </ul>
          @if (price.reason) {
            <div class="reason">
              @if (!layout.desktop()) {
                <app-avatar [url]="job.maalem?.photo_url ?? null" [name]="name()" [size]="48" />
              }
              <p class="bubble" dir="auto">{{ price.reason }}</p>
            </div>
          }
          <div class="grow"></div>
          <p class="muted note">{{ t.finalPrice.noWorkWithout }}</p>
          @if (error()) {
            <p class="error-box" role="alert">{{ error() }}</p>
          }
          <div class="buttons">
            <button type="button" class="btn btn-main" [disabled]="busy()" (click)="answer(true)">
              {{ t.finalPrice.accept(price.amount) }}
            </button>
            <button
              type="button"
              class="btn btn-ink-outline big"
              [disabled]="busy()"
              (click)="answer(false)"
            >
              {{
                visit()
                  ? t.finalPrice.refuseVisit(job.visit_price!)
                  : t.finalPrice.refuseKeep(job.agreed_price ?? 0)
              }}
            </button>
          </div>
        </main>
      </div>
    </div>
  `,
  styles: `
    .body {
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .panel {
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .who {
      display: flex;
      align-items: center;
      gap: 4px;
      min-height: 60px;
      padding: 0 var(--side) 0 8px;
    }
    .round {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      border: 1px solid var(--line);
      border-radius: 50%;
      background: var(--white);
    }
    .title {
      padding: 8px var(--side) 22px;
      text-wrap: balance;
    }
    .yellow {
      height: 208px;
      padding: 0 var(--side) 16px;
    }
    .amount {
      font-size: 160px;
      line-height: 154px;
    }
    .dh {
      font-size: 64px;
      line-height: 61px;
    }
    .checks {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 22px var(--side) 0;
      list-style: none;
      font-size: 17px;
    }
    .checks li {
      display: flex;
      gap: 12px;
    }
    .reason {
      display: flex;
      gap: 12px;
      padding: 22px var(--side) 0;
    }
    .bubble {
      flex: 1;
      padding: 12px 16px;
      border: 1px solid var(--line);
      border-radius: 4px var(--radius) var(--radius) var(--radius);
      background: var(--white);
    }
    .note {
      padding: 22px var(--side) 14px;
    }
    .error-box {
      margin: 0 var(--side) 12px;
    }
    .buttons {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 12px var(--side) calc(24px + env(safe-area-inset-bottom));
      background: var(--white);
      border-top: 1px solid var(--line);
    }
    .big {
      min-height: var(--button);
      font-size: 17px;
      white-space: normal;
    }
    .desk .body {
      flex-direction: row;
      flex-wrap: wrap;
    }
    .giant {
      flex: 1.7 1 560px;
      min-height: 420px;
      padding-block: 0 56px;
      padding-inline: 48px 24px;
    }
    .giant .ruler-marks {
      height: 76px;
      background:
        repeating-linear-gradient(90deg, var(--ink) 0 6px, transparent 6px 180px) 0 0 / 100% 76px
          no-repeat,
        repeating-linear-gradient(90deg, var(--ink) 0 4px, transparent 4px 36px) 0 0 / 100% 38px
          no-repeat;
    }
    .giant .amount {
      font-size: clamp(160px, 26vw, 400px);
      line-height: 0.96;
    }
    .giant .dh {
      font-size: clamp(64px, 10vw, 150px);
      line-height: 0.96;
    }
    .desk .panel {
      flex: 1 1 440px;
      min-width: 0;
      padding: 40px clamp(24px, 4vw, 48px) 32px;
      border-inline-start: 1px solid var(--line);
    }
    .desk .who {
      gap: 14px;
      padding: 0;
    }
    .desk .title {
      padding: 24px 0;
      font-size: 38px;
      line-height: 47px;
    }
    .desk .checks,
    .desk .reason,
    .desk .note {
      padding-inline: 0;
    }
    .desk .checks {
      gap: 12px;
      padding-top: 0;
      font-size: 18px;
    }
    .desk .reason {
      padding-top: 28px;
    }
    .desk .bubble {
      padding: 16px 20px;
      font-size: 17px;
      line-height: 26px;
    }
    .desk .error-box {
      margin-inline: 0;
    }
    .desk .buttons {
      gap: 10px;
      padding: 0;
      background: none;
      border: 0;
    }
  `,
})
export class JobFinalPrice {
  readonly job = input.required<Job>();
  readonly changed = output<Job>();

  protected readonly t = texts;
  protected readonly layout = inject(Layout);
  private readonly api = inject(Api);

  protected readonly name = computed(() => this.job().maalem?.name ?? '');
  /** The first price after a visit; otherwise a change of an accepted price. */
  protected readonly visit = computed(
    () => this.job().visit_price !== null && this.job().agreed_price === null,
  );
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected async answer(accept: boolean): Promise<void> {
    const price = this.job().pending_price;
    if (!price || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      // The amount the user saw: the server refuses if the maalem changed it meanwhile (rule 9).
      const path = `/price-changes/${price.id}/${accept ? 'accept' : 'refuse'}`;
      this.changed.emit(await this.api.post<Job>(path, { amount: price.amount }));
    } catch (problem) {
      this.error.set(errorText(problem instanceof ApiError ? problem.code : 'generic'));
    } finally {
      this.busy.set(false);
    }
  }
}
