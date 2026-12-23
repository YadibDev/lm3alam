import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { Bell } from '../notifications/bell';
import { texts } from '../texts/texts';
import { Avatar } from './icons';
import { LanguageButton } from './language-button';
import { Layout } from './layout';
import { Logo } from './logo';
import { Session } from './session';
import { Icon } from './icon';

/** The white header of every page except the home page. */
@Component({
  selector: 'app-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Avatar, Icon, Bell, LanguageButton, Logo],
  template: `
    @if (layout.desktop()) {
      <header class="wide desk">
        <nav class="group" [attr.aria-label]="t.header.home">
          <a routerLink="/" class="logo" [attr.aria-label]="t.homeLabel"><app-logo /></a>
          <a routerLink="/home" class="nav" [class.on]="active() === 'home'">{{ t.header.home }}</a>
          @if (session.signedIn()) {
            <a [routerLink]="jobsLink()" class="nav" [class.on]="active() === 'jobs'">
              {{ t.header.myJobs }}
              @if (badge()) {
                <span class="badge num" [attr.aria-label]="t.header.offersBadge(badge())">{{
                  badge()
                }}</span>
              }
            </a>
          }
        </nav>
        <span class="group right">
          <app-language-button />
          @if (session.me(); as me) {
            <a routerLink="/maalem" class="btn btn-tape"
              ><app-icon name="hammer" [size]="22" />{{ t.header.maalemMode }}</a
            >
            <app-bell />
            <a routerLink="/account" class="me">
              <app-avatar [url]="me.photo_url" [name]="me.first_name" [size]="44" />{{
                me.first_name
              }}
            </a>
          } @else {
            <a routerLink="/maalem" class="btn btn-ink-outline wide-btn">{{
              t.header.becomeMaalem
            }}</a>
            <a
              routerLink="/login"
              [queryParams]="{ next: router.url }"
              class="btn btn-main sign-in"
              >{{ t.header.signIn }}</a
            >
          }
        </span>
      </header>
    } @else {
      <header class="side phone">
        <a routerLink="/" class="logo" [attr.aria-label]="t.homeLabel"><app-logo /></a>
        <nav class="group" [attr.aria-label]="t.header.home">
          @if (session.signedIn()) {
            <a [routerLink]="jobsLink()" class="jobs">
              {{ t.header.myJobs }}
              @if (badge()) {
                <span class="badge num" [attr.aria-label]="t.header.offersBadge(badge())">{{
                  badge()
                }}</span>
              }
            </a>
          }
          @if (session.me(); as me) {
            <app-bell />
            <a routerLink="/account" class="me" [attr.aria-label]="t.header.account">
              <app-avatar [url]="me.photo_url" [name]="me.first_name" [size]="40" />
            </a>
          } @else {
            <app-language-button />
            <a routerLink="/login" [queryParams]="{ next: router.url }" class="btn btn-ink">{{
              t.header.signIn
            }}</a>
          }
        </nav>
      </header>
    }
  `,
  styles: `
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
      background: var(--white);
      border-bottom: 1px solid var(--line);
    }
    .phone {
      gap: 8px;
      height: 60px;
    }
    .phone .group {
      gap: 8px;
    }
    .desk {
      flex-wrap: wrap;
      gap: 0 32px;
      min-height: 76px;
    }
    .group {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .desk .group {
      flex-wrap: wrap;
      gap: 0 32px;
    }
    .desk .right {
      gap: 12px 20px;
      padding: 12px 0;
    }
    .logo {
      display: flex;
      align-items: center;
      min-height: 44px;
      font-size: 29px;
      line-height: 32px;
      font-weight: 700;
      letter-spacing: -0.05em;
    }
    .desk .logo {
      font-size: 36px;
      line-height: 40px;
    }
    .jobs {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 44px;
      color: var(--blue);
      font-weight: 600;
      white-space: nowrap;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 26px;
      height: 26px;
      padding: 0 7px;
      border-radius: 13px;
      background: var(--blue);
      color: var(--white);
      font-size: 20px;
      line-height: 20px;
    }
    .nav {
      position: relative;
      display: flex;
      align-items: center;
      gap: 8px;
      height: 76px;
      font-size: 17px;
      font-weight: 500;
    }
    .nav:hover {
      color: var(--blue);
    }
    .nav.on {
      color: var(--blue);
      font-weight: 600;
    }
    .nav.on::after {
      content: '';
      position: absolute;
      inset: auto 0 0;
      height: 4px;
      background: var(--blue);
    }
    .me {
      display: flex;
      align-items: center;
      gap: 12px;
      font-weight: 600;
    }
    @media (max-width: 379px) {
      .phone .logo {
        font-size: 22px;
      }
      .phone .jobs {
        gap: 4px;
        font-size: 14px;
      }
      .phone .group {
        gap: 4px;
      }
    }
    .wide-btn,
    .sign-in {
      min-height: 48px;
      padding: 0 20px;
      width: auto;
      font-size: 16px;
    }
  `,
})
export class Header implements OnInit {
  readonly active = input<'home' | 'jobs' | null>(null);

  protected readonly t = texts;
  protected readonly layout = inject(Layout);
  protected readonly session = inject(Session);
  protected readonly router = inject(Router);

  /** "Mes travaux" opens the newest active job, else the account page of person 1. */
  protected readonly jobsLink = computed(() => {
    const job = this.session.activeJob();
    if (!job) return '/account';
    return job.status === 'open' && job.offers_count > 0
      ? `/jobs/${job.id}/offers`
      : `/jobs/${job.id}`;
  });

  protected readonly badge = computed(() => {
    const job = this.session.activeJob();
    return job && job.status === 'open' ? job.offers_count : 0;
  });

  ngOnInit(): void {
    void this.session.refreshJobs();
  }
}
