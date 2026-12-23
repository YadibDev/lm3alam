import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { rating } from '../base/format';
import { Icon } from '../base/icon';
import { ago } from '../notifications/words';
import { areaOf, nameOf, texts } from '../texts/texts';
import { NearbyJob } from './types';
import { words } from './words';

/** One job of "Travaux près de vous". */
@Component({
  selector: 'app-job-card',
  imports: [RouterLink, Icon],
  template: `
    @let job = this.job();
    <a
      class="card job"
      [class.chosen]="chosen()"
      [attr.aria-current]="chosen() || null"
      [routerLink]="['/maalem/jobs', job.id]"
    >
      <span class="row">
        <span>
          <span class="problem">{{ nameOf(job.problem) }}</span>
          <span class="muted block"
            >{{ areaOf(job) }}{{ t.comma }}{{ ago(job.sent_at, now()) }}</span
          >
        </span>
        @if (job.distance_km !== null) {
          <span class="big-price km">
            <span class="num">{{ oneDecimal(job.distance_km) }}</span>
            <span class="num unit">{{ words().km }}</span>
          </span>
        }
      </span>
      @if (job.description) {
        <span class="description" dir="auto">{{ job.description }}</span>
      }
      <span class="row end">
        @if (job.my_offer?.state === 'pending') {
          <span class="green strong">{{ words().sentTitle }}</span>
        } @else if (job.customer_price !== null) {
          <span>
            <span class="big-price price">
              <span class="num">{{ job.customer_price }}</span>
              <span class="num dh">{{ t.price.dh }}</span>
            </span>
            <span class="small muted block">{{ words().customerOffers }}</span>
          </span>
        } @else {
          <span class="turn">{{ words().yourTurn }}</span>
        }
        <span class="media small muted">
          @if (job.photos) {
            <app-icon name="camera" [size]="20" />
            <span class="visually-hidden">{{ words().photos(job.photos) }}</span>
            <span aria-hidden="true">{{ job.photos }}</span>
          }
          @if (job.voices) {
            <app-icon name="mic" [size]="20" />
            <span class="visually-hidden">{{ words().voices }}</span>
            <span aria-hidden="true">{{ job.voices }}</span>
          }
        </span>
      </span>
    </a>
  `,
  styles: `
    .job {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px;
    }
    .job:hover {
      border-color: var(--ink);
    }
    .row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
    }
    .end {
      align-items: flex-end;
      min-height: 40px;
    }
    .problem {
      font-size: 19px;
      line-height: 26px;
      font-weight: 600;
    }
    .description {
      display: -webkit-box;
      overflow: hidden;
      overflow-wrap: anywhere;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
    }
    .km {
      flex-shrink: 0;
      gap: 4px;
      font-size: 34px;
      line-height: 33px;
    }
    .unit {
      font-size: 20px;
      line-height: 19px;
    }
    .price {
      gap: 5px;
      font-size: 40px;
      line-height: 38px;
    }
    .dh {
      font-size: 22px;
      line-height: 21px;
    }
    .turn {
      color: #1e46b8;
      font-weight: 600;
    }
    .media {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .media app-icon:not(:first-child) {
      margin-inline-start: 6px;
    }
    @media (min-width: 1024px) {
      .job {
        padding: 18px;
        border-width: 2px;
      }
      .chosen {
        border-color: var(--ink);
        background: #ffefc4;
      }
    }
  `,
})
export class JobCard {
  readonly job = input.required<NearbyJob>();
  readonly now = input.required<number>();
  readonly chosen = input(false);

  protected readonly t = texts;
  protected readonly words = words;
  protected readonly nameOf = nameOf;
  protected readonly areaOf = areaOf;
  protected readonly ago = ago;
  protected readonly oneDecimal = rating; // 1.2 → "1,2"
}
