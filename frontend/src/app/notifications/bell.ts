import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';

import { ApiError } from '../base/api';
import { Icon } from '../base/icon';
import { PageState } from '../base/page-state';
import { areaOf, errorText, nameOf, texts } from '../texts/texts';
import { linkOf, Notices } from './notices';
import { Notice } from './types';
import { ago, words } from './words';

/** The bell with its red dot, and the list it opens. */
@Component({
  selector: 'app-bell',
  imports: [Icon, PageState],
  template: `
    <button type="button" class="tool" [attr.aria-label]="label()" (click)="open()">
      <app-icon name="bell" [size]="22" />
      @if (notices.unread()) {
        <span class="dot"></span>
      }
    </button>
    <dialog #dialog class="sheet" aria-labelledby="notifications-title">
      <div class="head">
        <h2 id="notifications-title">{{ words().notifications }}</h2>
        <button
          type="button"
          class="close"
          [attr.aria-label]="words().close"
          (click)="dialog.close()"
        >
          <app-icon name="x" />
        </button>
      </div>
      @if (notices.unread()) {
        <button type="button" class="link all" (click)="readAll()">{{ words().readAll }}</button>
      }
      @switch (notices.system()) {
        @case ('default') {
          <div class="system">
            <p class="small">{{ words().turnOnText }}</p>
            <button type="button" class="btn btn-ink" (click)="notices.turnOn()">
              {{ words().turnOn }}
            </button>
          </div>
        }
        @case ('denied') {
          <p class="small muted">{{ words().blocked }}</p>
        }
      }
      @if (error() && notices.list()) {
        <p class="error-box" role="alert">{{ error() }}</p>
      }
      @if (notices.list(); as list) {
        <ul>
          @for (notice of list; track notice.id) {
            <li>
              <button
                type="button"
                class="notice"
                [class.new]="!notice.is_read"
                (click)="follow(notice)"
              >
                <span class="strong">{{ words().news[notice.kind] ?? notice.kind }}</span>
                @if (notice.job; as job) {
                  <span>{{ nameOf(job.problem) }}{{ t.comma }}{{ areaOf(job) }}</span>
                }
                <span class="small muted">{{ ago(notice.created_at, now()) }}</span>
              </button>
            </li>
          } @empty {
            <li class="slot">{{ words().noNews }}</li>
          }
        </ul>
      } @else {
        <app-page-state [error]="error()" (retry)="load()" />
      }
    </dialog>
  `,
  styles: `
    .tool {
      position: relative;
    }
    .dot {
      position: absolute;
      inset-inline-end: 5px;
      top: 4px;
      width: 12px;
      height: 12px;
      border: 2px solid var(--white);
      border-radius: 50%;
      background: #e24b4b;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .close {
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      border: 0;
      background: none;
    }
    .all {
      min-height: 44px;
    }
    .system {
      display: grid;
      justify-items: start;
      gap: 8px;
      margin: 8px 0;
      padding: 12px 14px;
      border-radius: var(--radius);
      background: var(--strip);
    }
    ul {
      display: grid;
      gap: 8px;
      margin-top: 8px;
    }
    .notice {
      display: grid;
      gap: 2px;
      width: 100%;
      padding: 12px 14px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--white);
      text-align: start;
    }
    .notice.new {
      border-color: #f1d27a;
      background: #fff7dd;
    }
    .notice:hover {
      border-color: var(--ink);
    }
  `,
  styleUrl: './tool.css',
})
export class Bell {
  protected readonly t = texts;
  protected readonly words = words;
  protected readonly nameOf = nameOf;
  protected readonly areaOf = areaOf;
  protected readonly ago = ago;
  protected readonly notices = inject(Notices);
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly now = signal(Date.now());
  protected readonly error = signal<string | null>(null);

  protected label(): string {
    const n = this.notices.unread();
    return n ? `${words().notifications}, ${words().unread(n)}` : words().notifications;
  }

  protected open(): void {
    this.now.set(Date.now());
    this.dialog().nativeElement.showModal();
    void this.load();
  }

  protected load(): Promise<void> {
    return this.attempt(() => this.notices.load());
  }

  protected readAll(): Promise<void> {
    return this.attempt(() => this.notices.readAll());
  }

  protected async follow(notice: Notice): Promise<void> {
    this.dialog().nativeElement.close();
    void this.attempt(() => this.notices.read(notice));
    const url = linkOf(notice);
    if (url) await this.router.navigateByUrl(url);
  }

  private async attempt(work: () => Promise<void>): Promise<void> {
    this.error.set(null);
    try {
      await work();
    } catch (problem) {
      this.error.set(errorText(problem instanceof ApiError ? problem.code : 'generic'));
    }
  }
}
