import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { texts } from '../texts/texts';
import { Icon } from './icon';

/** What a page shows while it loads, or when it cannot load (with "Réessayer"). */
@Component({
  selector: 'app-page-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    @if (error()) {
      <div class="box" role="alert">
        <p class="strong">{{ error() }}</p>
        @if (error() === t.errors.not_found) {
          <!-- trying again cannot help: offer the home page -->
          <a routerLink="/home" class="btn btn-outline">{{ t.page.home }}</a>
        } @else {
          <button type="button" class="btn btn-outline" (click)="retry.emit()">
            {{ t.page.retry }}
          </button>
        }
      </div>
    } @else {
      <div class="box muted" role="status">
        <app-icon name="loader" class="spin" [size]="28" />
        <span>{{ t.page.loading }}</span>
      </div>
    }
  `,
  styles: `
    .box {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
      padding: 56px var(--side);
      text-align: center;
    }
  `,
})
export class PageState {
  /** null while loading; the French sentence when the page cannot load. */
  readonly error = input<string | null>(null);
  readonly retry = output<void>();
  protected readonly t = texts;
}
