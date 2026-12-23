import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { Bouch3ayb } from './bouch3ayb/bouch3ayb';
import { words as helper } from './bouch3ayb/words';
import { Api } from './base/api';
import { Live } from './notifications/live';
import { texts } from './texts/texts';
import { Icon } from './base/icon';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, Icon, Bouch3ayb],
  template: `
    @if (!api.online()) {
      <div class="offline" role="status">
        <app-icon name="wifi-off" [size]="20" />{{ t.page.offline }}
      </div>
    }
    <router-outlet />
    <app-bouch3ayb role="complementary" [attr.aria-label]="helper().name" />
  `,
  styles: `
    .offline {
      position: sticky;
      top: 0;
      z-index: 1000;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 44px;
      padding: 8px var(--side);
      background: var(--red);
      color: var(--white);
      font-weight: 600;
      text-align: center;
    }
  `,
})
export class App {
  constructor() {
    inject(Live); // live updates while somebody is signed in
  }

  protected readonly api = inject(Api);
  protected readonly t = texts;
  protected readonly helper = helper;
}
