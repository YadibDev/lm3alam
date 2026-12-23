import { Component, DestroyRef, inject, input, signal } from '@angular/core';

import { Api } from '../base/api';
import { Icon } from '../base/icon';
import { texts } from '../texts/texts';
import { words } from './words';

/** The voice message of the customer. */
@Component({
  selector: 'app-voice-player',
  imports: [Icon],
  template: `
    <button
      type="button"
      [attr.aria-label]="playing() ? words().pause : words().play"
      (click)="toggle()"
    >
      <app-icon [name]="playing() ? 'pause' : 'play'" [size]="22" />
    </button>
    @if (failed()) {
      <span class="small red" role="alert">{{ t.errors.generic }}</span>
    } @else {
      <span class="bars" aria-hidden="true"></span>
      <span class="num muted">{{ time() }}</span>
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 6px 14px 6px 6px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--white);
    }
    button {
      display: grid;
      flex-shrink: 0;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      border-radius: 50%;
      background: var(--ink);
      color: var(--white);
    }
    .bars {
      flex: 1;
      height: 22px;
      background:
        repeating-linear-gradient(90deg, var(--ink) 0 3px, transparent 3px 12px) 0 50% / 100% 10px
          no-repeat,
        repeating-linear-gradient(
            90deg,
            transparent 0 6px,
            var(--ink) 6px 9px,
            transparent 9px 12px
          )
          0 50% / 100% 22px no-repeat;
    }
    .num {
      font-size: 22px;
    }
  `,
})
export class VoicePlayer {
  readonly url = input.required<string>();

  protected readonly t = texts;
  protected readonly words = words;
  private readonly api = inject(Api);
  private audio?: HTMLAudioElement;
  protected readonly playing = signal(false);
  protected readonly failed = signal(false);
  /** How much was heard: a recorded message does not know its own length. */
  protected readonly time = signal('0:00');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.audio?.pause());
  }

  protected async toggle(): Promise<void> {
    this.failed.set(false);
    try {
      if (!this.audio) {
        const audio = (this.audio = new Audio(await this.api.mediaUrl(this.url())));
        audio.onplay = () => this.playing.set(true);
        audio.onpause = () => this.playing.set(false);
        audio.ontimeupdate = () => {
          const seconds = Math.floor(audio.currentTime);
          this.time.set(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
        };
      }
      if (this.playing()) this.audio.pause();
      else await this.audio.play();
    } catch {
      this.audio = undefined;
      this.failed.set(true);
    }
  }
}
