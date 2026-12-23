import { ChangeDetectionStrategy, Component, computed } from '@angular/core';

import { Language, LANGUAGE_NAMES, language, setLanguage } from '../texts/texts';

/** One press changes the language of the pages. It shows the other language, in its own word. */
@Component({
  selector: 'app-language-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" class="link" [attr.lang]="other()" (click)="change()">
      {{ names[other()] }}
    </button>
  `,
  styles: `
    button {
      min-width: var(--touch);
      min-height: var(--touch);
      padding: 0 10px;
      white-space: nowrap;
    }
  `,
})
export class LanguageButton {
  protected readonly names = LANGUAGE_NAMES;
  protected readonly other = computed<Language>(() => (language() === 'fr' ? 'ar' : 'fr'));

  protected change(): void {
    setLanguage(this.other());
  }
}
