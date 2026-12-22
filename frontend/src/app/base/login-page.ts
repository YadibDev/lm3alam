import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import { errorText, nameOf, texts } from '../texts/texts';
import { Api, ApiError } from './api';
import { Header } from './header';
import { Avatar } from './icons';
import { JobDrafts } from './jobDraft';
import { PageState } from './page-state';
import { Session } from './session';
import { PlaceList } from './place-list';
import { Trade, TradesResponse } from './types';

interface TestUser {
  id: number;
  name: string;
  photo_url: string | null;
}

/** Only a path of this website, never another site (no "//evil.com"). */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  return next;
}

/**
 * STAND-IN for the login page of person 1. It goes back to `next` and shows a
 * short summary of the job draft, like the real page must do.
 */
@Component({
  selector: 'app-login-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Header, Avatar, PageState],
  template: `
    <div class="page">
      <app-header />
      <main class="page-main side content">
        <h1>{{ t.login.title }}</h1>

        @if (summary(); as summary) {
          <section class="card draft" aria-labelledby="draft-title">
            <h2 id="draft-title" class="strong">{{ t.login.draft }}</h2>
            <p>{{ summary }}</p>
            <p class="small muted">{{ t.login.afterLogin }}</p>
          </section>
        }

        <p class="muted">{{ t.login.standIn }}</p>
        @if (users(); as users) {
          <ul class="users">
            @for (user of users; track user.id) {
              <li>
                <button type="button" class="card user" [disabled]="busy()" (click)="choose(user)">
                  <app-avatar [url]="user.photo_url" [name]="user.name" [size]="44" />
                  <span>{{ t.login.as(user.name) }}</span>
                </button>
              </li>
            }
          </ul>
        } @else {
          <app-page-state [error]="error()" (retry)="load()" />
        }
        @if (session.me(); as me) {
          <p class="small muted">
            {{ t.login.signedInAs(me.first_name) }} ·
            <button type="button" class="link" (click)="session.signOut()">
              {{ t.login.signOut }}
            </button>
          </p>
        }
      </main>
    </div>
  `,
  styles: `
    .content {
      gap: 16px;
      width: 100%;
      max-width: 560px;
      margin: 0 auto;
      padding-block: 28px 40px;
    }
    h1 {
      font-size: 30px;
      line-height: 38px;
      font-weight: 600;
    }
    .draft {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 16px;
      background: var(--blue-soft);
      border-color: var(--blue-soft);
    }
    .users {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .user {
      display: flex;
      align-items: center;
      gap: 14px;
      width: 100%;
      min-height: 64px;
      padding: 10px 16px;
      color: var(--blue);
      font-weight: 600;
      text-align: start;
    }
    .user:hover {
      border-color: var(--blue);
    }
  `,
})
export class LoginPage implements OnInit {
  protected readonly t = texts;
  protected readonly session = inject(Session);
  private readonly api = inject(Api);
  private readonly drafts = inject(JobDrafts);
  private readonly router = inject(Router);

  protected readonly users = signal<TestUser[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  private readonly trades = signal<Trade[]>([]);
  private readonly places = inject(PlaceList);

  /** "Plombier · Fuite d’eau · 170 DH · 1 photo · message vocal" */
  protected readonly summary = computed(() => {
    const draft = this.drafts.draft();
    if (!draft.tradeId) return null;
    const trade = this.trades().find((item) => item.id === draft.tradeId);
    const problem = trade?.problems.find((item) => item.id === draft.problemTypeId);
    const parts = [
      trade ? nameOf(trade) : '',
      problem ? nameOf(problem) : '',
      draft.customerPrice ? `${draft.customerPrice} ${texts.price.dh}` : texts.login.noPrice,
    ];
    if (draft.photos.length) parts.push(texts.login.draftPhotos(draft.photos.length));
    if (draft.voice) parts.push(texts.login.draftVoice);
    if (draft.place) parts.push(this.places.label(draft.place.areaName));
    return parts.filter(Boolean).join(' · ');
  });

  ngOnInit(): void {
    void this.drafts.restore();
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      const [users, catalog] = await Promise.all([
        this.api.get<TestUser[]>('/dev/users'),
        this.api.get<TradesResponse>('/trades'),
        this.places.load().catch(() => null), // the town keeps its French name without the list
      ]);
      this.trades.set(catalog.trades);
      this.users.set(users);
    } catch (error) {
      this.error.set(error instanceof ApiError ? errorText(error.code) : texts.page.error);
    }
  }

  async choose(user: TestUser): Promise<void> {
    this.busy.set(true);
    try {
      await this.session.signInAs(user.id);
      const next = new URLSearchParams(window.location.search).get('next');
      await this.router.navigateByUrl(safeNext(next), { replaceUrl: true });
    } finally {
      this.busy.set(false);
    }
  }
}
