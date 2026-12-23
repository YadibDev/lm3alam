import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { rating } from '../../base/format';
import { Icon } from '../../base/icon';
import { Avatar } from '../../base/icons';
import { Layout } from '../../base/layout';
import { Offer } from '../../base/types';
import { texts } from '../../texts/texts';

/** One offer: who, the price, when, and "Accepter". */
@Component({
  selector: 'app-offer-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, Icon, Avatar],
  template: `
    @let offer = this.offer();
    <article
      class="card offer"
      [class.desk]="layout.desktop()"
      [class.chosen]="chosen()"
      [attr.aria-label]="offer.maalem.name"
    >
      <ng-template #who>
        <app-avatar
          [url]="offer.maalem.photo_url"
          [name]="offer.maalem.name"
          [size]="layout.desktop() ? 60 : 52"
        />
        <span class="who-text">
          <span class="name">{{ offer.maalem.name }}</span>
          @if (offer.maalem.ratings_count < 3) {
            <span class="chip new">{{ t.offers.new }}</span>
          } @else {
            <span class="stars small muted">
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" class="star">
                <path
                  d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z"
                />
              </svg>
              <span class="strong ink">{{ note() }}</span>{{
                t.offers.reviews(offer.maalem.ratings_count)
              }}
            </span>
          }
        </span>
      </ng-template>

      @if (layout.desktop()) {
        <button
          type="button"
          class="who"
          [attr.aria-label]="t.offers.profileOf(offer.maalem.name)"
          [attr.aria-pressed]="chosen()"
          (click)="pick.emit()"
        >
          <ng-container *ngTemplateOutlet="who" />
        </button>
      } @else {
        <a
          class="who"
          [routerLink]="['/maalems', offer.maalem.id]"
          [attr.aria-label]="t.offers.profileOf(offer.maalem.name)"
        >
          <ng-container *ngTemplateOutlet="who" />
        </a>
      }

      <span class="when">
        <span class="strong eta"
          ><app-icon name="clock" [size]="18" [stroke]="2.4" />{{
            t.offers.arrivesIn(offer.eta_minutes)
          }}</span
        >
        <span class="small muted">{{ kindText() }}</span>
      </span>

      <span class="price">
        <span class="big-price"
          ><span class="num amount">{{ offer.amount }}</span
          ><span class="num dh">{{ t.price.dh }}</span></span
        >
        @if (offer.kind === 'visit') {
          <span class="chip">{{ t.offers.visit }}</span>
        }
      </span>

      <button type="button" class="btn btn-main accept" [disabled]="busy()" (click)="accept.emit()">
        {{ t.offers.accept }}
      </button>
      <button type="button" class="link refuse" [disabled]="busy()" (click)="refuse.emit()">
        {{ t.offers.refuse }}
      </button>
    </article>
  `,
  styles: `
    .offer {
      display: grid;
      grid-template-columns: 1fr auto;
      align-items: center;
      gap: 12px;
      padding: 14px 16px;
    }
    .who {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
      padding: 0;
      border: 0;
      background: none;
      color: var(--ink);
      text-align: start;
    }
    .who-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .name {
      font-size: 18px;
      font-weight: 600;
    }
    .stars,
    .eta {
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .star {
      fill: var(--tape);
      stroke: #9a6a00;
      stroke-width: 1.8;
      stroke-linejoin: round;
    }
    .ink {
      color: var(--ink);
    }
    .chip {
      align-self: flex-end;
      padding: 1px 8px;
      border-radius: 6px;
      background: var(--blue-soft);
      color: var(--blue);
      font-size: 14px;
      line-height: 20px;
      font-weight: 600;
    }
    .new {
      align-self: flex-start;
    }
    .when {
      display: flex;
      flex-direction: column;
      gap: 2px;
      grid-row: 2;
    }
    .price {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 2px;
      grid-column: 2;
      grid-row: 1;
    }
    .big-price {
      gap: 5px;
    }
    .amount {
      font-size: 46px;
      line-height: 44px;
    }
    .dh {
      font-size: 24px;
      line-height: 23px;
    }
    .accept {
      width: auto;
      min-width: 118px;
      min-height: 48px;
    }
    .refuse {
      grid-column: 2;
      min-height: 44px;
      color: var(--red);
    }
    .desk {
      display: flex;
      flex-wrap: wrap;
      gap: 12px 20px;
      padding: 16px 18px;
      border-width: 2px;
    }
    .desk.chosen {
      border-color: var(--blue);
    }
    .desk .who {
      flex: 1 1 180px;
      gap: 14px;
    }
    .desk .name {
      font-size: 20px;
      line-height: 26px;
    }
    .desk .when {
      flex: 1 1 210px;
    }
    .desk .price {
      flex: 0 1 116px;
    }
    .desk .amount {
      font-size: 52px;
      line-height: 50px;
    }
    .desk .dh {
      font-size: 26px;
      line-height: 25px;
    }
    .desk .accept {
      min-width: 128px;
      min-height: 52px;
    }
  `,
})
export class OfferCard {
  readonly offer = input.required<Offer>();
  readonly chosen = input(false);
  readonly busy = input(false);
  readonly accept = output<void>();
  readonly refuse = output<void>();
  readonly pick = output<void>();

  protected readonly t = texts;
  protected readonly layout = inject(Layout);
  protected readonly note = computed(() => rating(this.offer().maalem.rating));
  protected readonly kindText = computed(() => {
    const offer = this.offer();
    if (offer.kind === 'visit') return texts.offers.visitThen;
    return offer.parts_included ? texts.offers.fixedWithParts : texts.offers.fixedWithoutParts;
  });
}
