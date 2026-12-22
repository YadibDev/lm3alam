import { effect, inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

import { language, texts } from '../texts/texts';

/**
 * The `title` of a route is a key of `texts.titles` ("newJob"), shown in the chosen
 * language. A title that is not a key (pages of the others) is shown as it is.
 */
@Injectable({ providedIn: 'root' })
export class PageTitles extends TitleStrategy {
  private readonly title = inject(Title);
  private key: string | undefined;

  constructor() {
    super();
    effect(() => {
      language();
      this.show();
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.key = this.buildTitle(snapshot);
    this.show();
  }

  private show(): void {
    const titles = texts.titles as Readonly<Record<string, string>>;
    this.title.setTitle((this.key && titles[this.key]) || this.key || titles['home']);
  }
}
