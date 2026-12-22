import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { texts } from '../texts/texts';
import { Header } from './header';

/**
 * STAND-IN for the pages of the others (account, maalem profile, maalem side,
 * Bouch3ayb, Arabic) and for unknown addresses.
 */
@Component({
  selector: 'app-soon-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Header, RouterLink],
  template: `
    <div class="page">
      <app-header [active]="active" />
      <main class="page-main side box">
        <h1>{{ notFound ? t.page.notFound : t.soon.title }}</h1>
        @if (!notFound) {
          <p class="muted">{{ t.soon.text }}</p>
        }
        <a routerLink="/" class="btn btn-outline">{{ t.page.home }}</a>
      </main>
    </div>
  `,
  styles: `
    .box {
      align-items: center;
      justify-content: center;
      gap: 16px;
      padding-block: 48px;
      text-align: center;
    }
    h1 {
      font-size: 30px;
      line-height: 38px;
      font-weight: 600;
    }
  `,
})
export class SoonPage {
  protected readonly t = texts;
  private readonly data = inject(ActivatedRoute).snapshot.data;
  protected readonly notFound = this.data['notFound'] === true;
  protected readonly active = (this.data['active'] as 'jobs' | 'bouch3ayb' | undefined) ?? null;
}
