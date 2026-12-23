import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import { dayAndMonth, rating } from '../../base/format';
import { Avatar } from '../../base/icons';
import { Stars } from '../../base/stars';
import { Minutes } from '../../base/minutes';
import { Offer } from '../../base/types';
import { areaOf, texts, workers } from '../../texts/texts';

/** Computer: the maalem of the chosen offer, with the reviews and "Accepter". */
@Component({
  selector: 'app-maalem-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Minutes, Avatar, Stars],
  template: `
    @let offer = this.offer();
    <aside class="card panel" [attr.aria-label]="offer.maalem.name">
      <div class="who">
        <app-avatar [url]="offer.maalem.photo_url" [name]="offer.maalem.name" [size]="88" />
        <span>
          <span class="name block">{{ offer.maalem.name }}</span>
          <span class="block">{{ tradeAt() }}</span>
        </span>
      </div>
      <div class="stats">
        <span class="stat">
          <span class="num">{{ offer.maalem.ratings_count ? note() : '–' }}</span>
          <span class="small muted"
            >{{ t.offers.ratingOf }} {{ t.offers.reviews(offer.maalem.ratings_count) }}</span
          >
        </span>
        <span class="stat">
          <span class="num">{{ offer.maalem.jobs_done }}</span>
          <span class="small muted">{{ t.offers.jobsDone }}</span>
        </span>
        <span class="stat">
          <span class="num">
            <span aria-hidden="true"><app-minutes [n]="offer.eta_minutes" /></span>
            <span class="visually-hidden">{{ t.sent.minutesLong(offer.eta_minutes) }}</span>
          </span>
          <span class="small muted">{{ t.offers.toArrive }}</span>
        </span>
      </div>
      <div class="body">
        <section>
          <h2 class="title">{{ t.offers.clientReviews }}</h2>
          @for (review of offer.maalem.reviews; track $index) {
            <div class="review">
              <span class="line">
                <app-stars [value]="review.stars" [readonly]="true" [size]="18" />
                <span class="small muted"
                  >{{ firstName(review.author_name) }}{{ t.comma
                  }}{{ day(review.created_at) }}</span
                >
              </span>
              @if (review.comment) {
                <span dir="auto">{{ review.comment }}</span>
              }
            </div>
          } @empty {
            <p class="muted review">{{ t.offers.noReviews }}</p>
          }
        </section>
        <button type="button" class="btn btn-main" [disabled]="busy()" (click)="accept.emit()">
          {{ acceptText() }}
        </button>
      </div>
    </aside>
  `,
  styles: `
    .panel {
      overflow: hidden;
    }
    .who {
      display: flex;
      align-items: center;
      gap: 18px;
      padding: 24px;
    }
    .name {
      font-size: 28px;
      line-height: 36px;
      font-weight: 600;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      padding: 14px 12px;
      border-block: 1px solid var(--line);
    }
    .stat {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      text-align: center;
    }
    .stat .num {
      font-size: 42px;
      line-height: 40px;
    }
    .body {
      display: flex;
      flex-direction: column;
      gap: 18px;
      padding: 18px 24px 24px;
    }
    .title {
      padding-bottom: 10px;
      font-size: 17px;
      line-height: 24px;
      font-weight: 600;
    }
    .review {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 14px 0;
      border-top: 1px solid var(--line);
    }
    .line {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
  `,
})
export class MaalemPanel {
  readonly offer = input.required<Offer>();
  readonly tradeId = input.required<string>();
  readonly busy = input(false);
  readonly accept = output<void>();

  protected readonly t = texts;
  protected readonly note = computed(() => rating(this.offer().maalem.rating));
  protected readonly tradeAt = computed(() => {
    const word = workers(this.tradeId(), 1);
    return texts.offers.tradeAt(
      word.charAt(0).toUpperCase() + word.slice(1),
      areaOf(this.offer().maalem),
    );
  });
  protected readonly acceptText = computed(() => {
    const offer = this.offer();
    return offer.kind === 'visit'
      ? texts.offers.acceptVisit(offer.amount)
      : texts.offers.acceptFixed(offer.amount);
  });
  protected readonly day = dayAndMonth;

  protected firstName(name: string): string {
    return name.split(' ')[0] ?? name;
  }
}
