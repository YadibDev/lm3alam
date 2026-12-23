import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';

import { Api } from './api';

/** A photo of a job. Job photos need the login, so they are fetched first. */
@Component({
  selector: 'app-media-img',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (src(); as src) {
      <img [src]="src" [alt]="alt()" [style.object-fit]="fit()" />
    }
  `,
  styles: `
    :host {
      display: block;
      overflow: hidden;
      background: var(--strip);
    }
    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  `,
})
export class MediaImg {
  readonly url = input.required<string>();
  readonly alt = input('');
  readonly fit = input<'cover' | 'contain'>('cover');

  private readonly api = inject(Api);
  protected readonly src = signal<string | null>(null);

  constructor() {
    effect(() => {
      const url = this.url();
      this.src.set(null);
      this.api.mediaUrl(url).then(
        (src) => {
          if (url === this.url()) this.src.set(src);
        },
        () => undefined, // stays an empty grey box
      );
    });
  }
}
