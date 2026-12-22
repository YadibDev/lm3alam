import { Injectable, signal } from '@angular/core';

/** Phone layout under 1024 px, computer layout from 1024 px. */
export const DESKTOP_QUERY = '(min-width: 1024px)';

@Injectable({ providedIn: 'root' })
export class Layout {
  readonly desktop = signal(false);

  constructor() {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const query = window.matchMedia(DESKTOP_QUERY);
    this.desktop.set(query.matches);
    query.addEventListener('change', (event) => this.desktop.set(event.matches));
  }
}
