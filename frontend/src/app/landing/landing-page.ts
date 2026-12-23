import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api } from '../base/api';
import { Icon } from '../base/icon';
import { Avatar, TradeIcon } from '../base/icons';
import { Logo } from '../base/logo';
import { PricePicker } from '../base/price-picker';
import { Session } from '../base/session';
import { Trade, TradesResponse } from '../base/types';
import { Conversation } from '../bouch3ayb/conversation';
import { Model3d } from '../bouch3ayb/model3d';
import {
  LANGUAGE_NAMES,
  Language,
  language,
  nameOf,
  problemA,
  setLanguage,
  texts,
} from '../texts/texts';
import { words } from './words';

/** The usual price of a leak, as Bouch3ayb says it. */
const USUAL = { low: 100, high: 200 };

/** Route `/about`: presents maalem to someone who does not know it yet. */
@Component({
  selector: 'app-landing-page',
  imports: [RouterLink, Icon, Avatar, TradeIcon, PricePicker, Model3d, Logo],
  templateUrl: './landing-page.html',
  styleUrl: './landing-page.css',
})
export class LandingPage implements OnInit {
  protected readonly t = texts;
  protected readonly words = words;
  protected readonly nameOf = nameOf;
  protected readonly names = LANGUAGE_NAMES;
  protected readonly session = inject(Session);
  private readonly api = inject(Api);
  private readonly chat = inject(Conversation);

  protected readonly other = computed<Language>(() => (language() === 'fr' ? 'ar' : 'fr'));
  protected readonly stepIcons = ['camera', 'user', 'circle-check'];
  protected readonly trades = signal<Trade[]>([]);

  protected readonly usual = USUAL;
  protected readonly legend = computed(() =>
    this.t.price.usual(problemA('leak'), USUAL.low, USUAL.high),
  );
  protected readonly price = signal(150);
  /** Invented answers, shown as an example: nobody works under the usual price. */
  protected readonly replies = computed(() => {
    const fair = Math.max(this.price(), USUAL.low);
    return [
      {
        name: 'Said',
        photo: '/people/said.svg',
        eta: 15,
        kind: this.t.offers.fixedWithoutParts,
        amount: fair,
      },
      {
        name: 'Youssef',
        photo: '/people/youssef.svg',
        eta: 10,
        kind: this.t.offers.fixedWithParts,
        amount: fair + 30,
      },
      {
        name: 'Hassan',
        photo: '/people/hassan.svg',
        eta: 30,
        kind: this.t.offers.visitThen,
        amount: 50,
      },
    ];
  });

  async ngOnInit(): Promise<void> {
    try {
      this.trades.set((await this.api.get<TradesResponse>('/trades')).trades);
    } catch {
      // The section stays hidden; the main button still leads to the trades.
    }
  }

  protected switchLanguage(): void {
    setLanguage(this.other());
  }

  protected ask(question?: string): void {
    this.chat.isOpen.set(true);
    if (question) void this.chat.send(question);
  }
}
