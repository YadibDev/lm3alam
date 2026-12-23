import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { timeOfDay } from '../base/format';
import { Avatar } from '../base/icons';
import { Logo } from '../base/logo';
import { texts } from '../texts/texts';
import { MaalemStore } from './maalem-store';
import { words } from './words';

/** The yellow header of the maalem side, with the "Disponible" switch. Grey while switched off.
 * On "Gains" the money takes the place of the switch. */
@Component({
  selector: 'app-maalem-header',
  imports: [RouterLink, Avatar, Logo],
  template: `
    @if (store.me(); as me) {
      <header class="wide" [class.off]="!earnings() && !me.is_available" [class.money]="earnings()">
        <nav [attr.aria-label]="words().menu">
          <a routerLink="/maalem" class="logo" [attr.aria-label]="t.homeLabel"
            ><app-logo class="case-on-phone"
          /></a>
          <a
            routerLink="/maalem"
            class="tab"
            [class.on]="!earnings()"
            [attr.aria-current]="earnings() ? null : 'page'"
            >{{ words().jobs }}</a
          >
          <a
            routerLink="/maalem/earnings"
            class="tab"
            [class.on]="earnings()"
            [attr.aria-current]="earnings() ? 'page' : null"
            >{{ words().earnings }}</a
          >
        </nav>
        <a routerLink="/account" class="me">
          <app-avatar
            [url]="me.photo_url"
            [name]="me.first_name"
            [size]="44"
            [label]="words().account"
          />
          <span class="name">{{ me.first_name }}</span>
        </a>
        @if (earnings()) {
          <div class="amount"><ng-content /></div>
        } @else {
          <div class="available">
            <span class="text">
              <span class="title" id="available">{{
                me.is_available ? words().on : words().off
              }}</span>
              <span class="sub">{{ sub() }}</span>
            </span>
            <button
              type="button"
              role="switch"
              aria-labelledby="available"
              [attr.aria-checked]="me.is_available"
              (click)="flip.emit(!me.is_available)"
            >
              <span></span>
            </button>
          </div>
        }
        <div class="ruler-marks down"></div>
      </header>
    }
  `,
  styles: `
    header {
      position: relative;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0 12px;
      padding-block: 8px 40px;
      padding-inline: var(--side);
      background: var(--tape);
    }
    .off {
      background: var(--line);
    }
    nav,
    .me,
    .available {
      display: flex;
      align-items: center;
    }
    nav {
      gap: 2px;
    }
    .logo {
      display: flex;
      align-items: center;
      margin-inline-end: 12px;
      font-size: 29px;
      line-height: 44px;
      font-weight: 700;
      letter-spacing: -0.05em;
    }
    .tab {
      display: flex;
      align-items: center;
      min-height: 44px;
      padding: 0 12px;
      border-radius: var(--radius);
      font-weight: 600;
    }
    .on {
      background: var(--ink);
      color: var(--white);
    }
    .name {
      display: none;
    }
    .available {
      flex: 1 0 100%;
      justify-content: space-between;
      gap: 16px;
      padding-top: 8px;
    }
    .amount {
      flex: 1 0 100%;
    }
    .text {
      display: flex;
      flex-direction: column;
    }
    .title {
      font-size: 26px;
      line-height: 33px;
      font-weight: 600;
    }
    [role='switch'] {
      display: flex;
      flex-shrink: 0;
      width: 88px;
      height: 50px;
      padding: 5px;
      border: 0;
      border-radius: 25px;
      background: #59677d;
    }
    [role='switch'][aria-checked='true'] {
      justify-content: flex-end;
      background: var(--ink);
    }
    [role='switch'] span {
      width: 40px;
      height: 40px;
      border-radius: 20px;
      background: var(--white);
    }
    @media (max-width: 359px) {
      header {
        column-gap: 4px;
      }
      .logo {
        margin-inline-end: 4px;
        font-size: 24px;
      }
      .tab {
        padding: 0 7px;
      }
    }
    @media (min-width: 1024px) {
      header {
        flex-wrap: nowrap;
        min-height: 104px;
        padding-block: 0 28px;
        padding-inline: var(--wide-side);
      }
      .money {
        flex-wrap: wrap;
        padding-block: 16px 60px;
      }
      .logo {
        margin-inline-end: 22px;
        font-size: 36px;
      }
      .tab {
        padding: 0 18px;
      }
      .available {
        order: 1;
        flex: 0 1 auto;
        margin-inline-start: auto;
        padding: 0;
      }
      .text {
        align-items: flex-end;
      }
      .title {
        font-size: 18px;
        line-height: 24px;
      }
      .sub {
        font-size: 14px;
        line-height: 20px;
      }
      .me {
        order: 2;
        gap: 12px;
        margin-inline-start: 16px;
      }
      .money .me {
        order: 0;
      }
      .name {
        display: block;
        font-weight: 600;
      }
    }
  `,
})
export class MaalemHeader {
  readonly earnings = input(false);
  readonly flip = output<boolean>();

  protected readonly t = texts;
  protected readonly words = words;
  protected readonly store = inject(MaalemStore);
  protected readonly sub = computed(() => {
    const me = this.store.me();
    return me?.is_available && me.available_until
      ? words().until(timeOfDay(me.available_until))
      : words().offText;
  });
}
