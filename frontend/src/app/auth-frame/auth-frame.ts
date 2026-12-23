import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';

import { LanguageButton } from '../base/language-button';
import { Logo } from '../base/logo';
import { language, texts } from '../texts/texts';

/** The yellow tape of the home page beside (or above, on a phone) the page's own content. */
@Component({
  selector: 'app-auth-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LanguageButton, RouterLink, Logo],
  styleUrl: './auth-frame.css',
  template: `
    <header class="tape">
      <div class="top">
        <a routerLink="/" class="logo" [attr.aria-label]="t.homeLabel"><app-logo /></a>
        <app-language-button />
      </div>
      <p class="tagline">{{ t.home.tagline }}</p>
      <p class="tagline2" [attr.lang]="other()" [attr.dir]="other() === 'ar' ? 'rtl' : 'ltr'">
        {{ t.home.taglineOther }}
      </p>
      <div class="ruler-marks down"></div>
    </header>
    <main>
      <div class="content"><ng-content /></div>
    </main>
  `,
})
export class AuthFrame {
  protected readonly t = texts;
  protected readonly other = computed(() => (language() === 'fr' ? 'ar' : 'fr'));
}
