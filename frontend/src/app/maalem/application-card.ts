import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ago } from '../notifications/words';
import { areaOf, nameOf } from '../texts/texts';
import { Application } from './types';
import { progressText, words } from './words';

/** One offer of "Mes candidatures", with the answer of the customer. */
@Component({
  selector: 'app-application-card',
  imports: [RouterLink],
  template: `
    @let offer = application();
    <a
      class="card"
      [class]="offer.state"
      [class.chosen]="chosen()"
      [attr.aria-current]="chosen() || null"
      [routerLink]="['/maalem/applications', offer.job_id]"
    >
      <span class="row">
        <strong>{{ nameOf(offer.job.problem) }}</strong>
        <span class="state">{{ words().states[offer.state] }}</span>
      </span>
      <span class="small muted"
        >{{ areaOf(offer.job) }} · {{ words().sentAgo(ago(offer.created_at, now())) }}</span
      >
      <span class="strong">{{ proposal() }}</span>
      <span class="small muted answer">{{ answer() }}</span>
    </a>
  `,
  styles: `
    a {
      --edge: var(--line);
      --text: var(--muted);
      --back: var(--strip);
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 14px 16px;
      border-color: var(--edge);
    }
    a:hover {
      border-color: var(--ink);
    }
    .pending {
      --text: #805300;
      --back: #fff2cc;
    }
    .accepted {
      --edge: #b7e4d2;
      --text: #0b6b44;
      --back: #e7f7f1;
    }
    .rejected {
      --edge: #e8c5c5;
      --text: #a83232;
      --back: #fce8e8;
    }
    .row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }
    strong {
      font-size: 17px;
      font-weight: 600;
    }
    .state {
      flex-shrink: 0;
      padding: 2px 10px;
      border-radius: 20px;
      background: var(--back);
      color: var(--text);
      font-size: 13px;
      line-height: 20px;
      font-weight: 600;
    }
    .accepted .answer {
      color: var(--text);
    }
    @media (min-width: 1024px) {
      a {
        border-width: 2px;
      }
      .chosen {
        border-color: var(--ink);
        background: #ffefc4;
      }
    }
  `,
})
export class ApplicationCard {
  readonly application = input.required<Application>();
  readonly now = input.required<number>();
  readonly chosen = input(false);

  protected readonly words = words;
  protected readonly nameOf = nameOf;
  protected readonly areaOf = areaOf;
  protected readonly ago = ago;
  protected readonly proposal = computed(() => {
    const { kind, amount } = this.application();
    return kind === 'visit' ? words().proposalVisit(amount) : words().proposal(amount);
  });
  /** The customer's answer; once accepted, where the job is ("Vous êtes chez le client."). */
  protected readonly answer = computed(() => {
    const offer = this.application();
    const progress = offer.state === 'accepted' ? progressText(offer.job.status) : null;
    return progress ?? words().answers[offer.refused ? 'refused' : offer.state];
  });
}
