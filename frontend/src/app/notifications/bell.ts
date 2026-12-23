import { Component, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';

import { ApiError } from '../base/api';
import { Icon } from '../base/icon';
import { PageState } from '../base/page-state';
import { areaOf, errorText, nameOf, texts } from '../texts/texts';
import { linkOf, Notices } from './notices';
import { Notice } from './types';
import { ago, words } from './words';

export function notificationPageSize(width: number, height: number): number {
  if (width < 640) return height < 700 ? 4 : 6;
  if (width < 1024) return height < 760 ? 6 : 8;
  return height < 760 ? 8 : 10;
}

function currentPageSize(): number {
  return typeof window === 'undefined'
    ? 8
    : notificationPageSize(window.innerWidth, window.innerHeight);
}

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
        <ul class="notice-list">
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
        @if (notices.next() !== null || notices.page() > 1) {
          <nav class="pagination" [attr.aria-label]="words().pagination">
            <button
              type="button"
              [disabled]="paging() || notices.page() === 1"
              (click)="previousPage()"
            >
              {{ words().previousPage }}
            </button>
            <span aria-live="polite">{{ words().page(notices.page()) }}</span>
            <button
              type="button"
              [disabled]="paging() || notices.next() === null"
              (click)="nextPage()"
            >
              {{ words().nextPage }}
            </button>
          </nav>
        }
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
      max-height: min(52dvh, 520px);
      margin-top: 8px;
      overflow-y: auto;
      overscroll-behavior: contain;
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
    .pagination {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 8px;
      padding-top: 12px;
    }
    .pagination button {
      min-width: 0;
      min-height: 44px;
      padding: 4px 8px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--white);
      font-size: 14px;
      font-weight: 600;
    }
    .pagination button:disabled {
      color: var(--muted);
      opacity: 0.6;
    }
    .pagination span {
      color: var(--muted);
      font-size: 14px;
      white-space: nowrap;
    }
    @media (max-height: 700px) {
      ul {
        max-height: 40dvh;
      }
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
  protected readonly pageLimit = signal(currentPageSize());
  protected readonly paging = signal(false);

  protected label(): string {
    const n = this.notices.unread();
    return n ? `${words().notifications}, ${words().unread(n)}` : words().notifications;
  }

  protected open(): void {
    this.now.set(Date.now());
    this.pageLimit.set(currentPageSize());
    this.dialog().nativeElement.showModal();
    void this.load();
  }

  @HostListener('window:resize')
  protected resized(): void {
    const limit = currentPageSize();
    if (limit === this.pageLimit()) return;
    this.pageLimit.set(limit);
    if (this.dialog().nativeElement.open) void this.load();
  }

  protected load(): Promise<void> {
    return this.attempt(() => this.notices.load(this.pageLimit()));
  }

  protected previousPage(): Promise<void> {
    return this.changePage(() => this.notices.previousPage());
  }

  protected nextPage(): Promise<void> {
    return this.changePage(() => this.notices.nextPage());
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

  private async changePage(work: () => Promise<void>): Promise<void> {
    if (this.paging()) return;
    this.paging.set(true);
    try {
      await this.attempt(work);
    } finally {
      this.paging.set(false);
    }
  }
}
