import { Component, computed, inject, OnInit, output, signal } from '@angular/core';

import { Api } from '../base/api';
import { Icon } from '../base/icon';
import { TradeIcon } from '../base/icons';
import { LanguageButton } from '../base/language-button';
import { PageState } from '../base/page-state';
import { PlaceList } from '../base/place-list';
import { myPosition, Point } from '../base/places';
import { Trade, TradesResponse } from '../base/types';
import { nameOf } from '../texts/texts';
import { codeOf } from './maalem-store';
import { problemText, words } from './words';

/** "Devenir maalem": the trades and the town. The name and phone are in the account already. */
@Component({
  selector: 'app-become-maalem',
  imports: [Icon, LanguageButton, PageState, TradeIcon],
  template: `
    <div class="top">
      <h1 class="page-title">{{ words().become }}</h1>
      <app-language-button />
    </div>
    <p class="muted">{{ words().becomeText }}</p>
    @if (trades(); as trades) {
      <form (submit)="$event.preventDefault(); send()">
        <fieldset>
          <legend>{{ words().yourTrades }}</legend>
          @for (trade of trades; track trade.id) {
            <label class="card trade">
              <input type="checkbox" [checked]="chosen().has(trade.id)" (change)="flip(trade.id)" />
              <app-trade-icon [trade]="trade.id" [size]="40" />
              <span class="strong">{{ nameOf(trade) }}</span>
            </label>
          }
        </fieldset>
        <div class="town">
          <label for="town">{{ words().yourTown }}</label>
          <select id="town" aria-describedby="town-text" (change)="pick($any($event.target).value)">
            <option value="" [selected]="!town()">
              {{ position() ? words().positionFound(position()!) : words().chooseTown }}
            </option>
            @for (city of cities(); track city.name) {
              <option [value]="city.name" [selected]="town() === city.name">
                {{ nameOf(city) }}
              </option>
            }
          </select>
          <button
            type="button"
            class="btn btn-ink-outline"
            [disabled]="locating()"
            (click)="locate()"
          >
            <app-icon name="map-pin" [size]="22" />{{ words().myPosition }}
          </button>
          <p id="town-text" class="small muted">{{ words().townText }}</p>
        </div>
        @if (error()) {
          <p class="error-box" role="alert">{{ error() }}</p>
        }
        <button type="submit" class="btn btn-main" [disabled]="busy()">
          {{ words().become }}
        </button>
      </form>
    } @else {
      <app-page-state [error]="error()" (retry)="load()" />
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 12px;
      width: 100%;
      max-width: 480px;
      margin-inline: auto;
      padding: 28px var(--side) 130px; /* free of Bouch3ayb */
    }
    form,
    fieldset,
    .town {
      display: grid;
      gap: 10px;
      min-width: 0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    form {
      gap: 24px;
      margin-top: 12px;
    }
    legend,
    .town label {
      padding: 0;
      font-weight: 600;
    }
    legend {
      margin-bottom: 10px;
    }
    .trade {
      display: flex;
      align-items: center;
      gap: 14px;
      min-height: 64px;
      padding: 8px 16px;
      cursor: pointer;
    }
    .trade:has(:checked) {
      border-color: var(--ink);
      box-shadow: inset 0 0 0 1px var(--ink);
    }
    input {
      width: 24px;
      height: 24px;
      accent-color: var(--ink);
    }
    select {
      width: 100%;
      min-height: var(--button);
      padding-inline: 14px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--white);
      color: var(--ink);
      font: inherit;
    }
    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
  `,
})
export class BecomeMaalem implements OnInit {
  readonly done = output<void>();

  protected readonly words = words;
  protected readonly nameOf = nameOf;
  private readonly api = inject(Api);
  private readonly places = inject(PlaceList);

  protected readonly trades = signal<Trade[] | null>(null);
  protected readonly cities = computed(() =>
    [...(this.places.value()?.cities ?? [])].sort((a, b) => nameOf(a).localeCompare(nameOf(b))),
  );
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());
  /** The town chosen in the list, or the name of the town at the position of the phone. */
  protected readonly town = signal('');
  protected readonly position = signal<string | null>(null);
  private point: Point | null = null;
  protected readonly locating = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    void this.load();
  }

  protected async load(): Promise<void> {
    this.error.set(null);
    try {
      const [{ trades }] = await Promise.all([
        this.api.get<TradesResponse>('/trades'),
        this.places.load(),
      ]);
      this.trades.set(trades.filter((trade) => trade.is_open));
    } catch (problem) {
      this.error.set(problemText(codeOf(problem)));
    }
  }

  protected flip(id: string): void {
    this.chosen.update((ids) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  protected pick(name: string): void {
    this.town.set(name);
    this.position.set(null);
    this.point = this.cities().find((city) => city.name === name) ?? null;
  }

  protected async locate(): Promise<void> {
    this.locating.set(true);
    this.error.set(null);
    try {
      this.point = await myPosition();
      this.town.set('');
      this.position.set(this.places.label(this.places.nameAt(this.point)));
    } catch {
      this.error.set(words().positionFailed);
    } finally {
      this.locating.set(false);
    }
  }

  protected async send(): Promise<void> {
    if (this.busy()) return;
    if (!this.chosen().size) return this.error.set(words().tradesNeeded);
    if (!this.point) return this.error.set(words().townNeeded);
    this.busy.set(true);
    this.error.set(null);
    try {
      const { lat, lng } = this.point;
      await this.api.post('/maalem/register', { trades: [...this.chosen()], lat, lng });
      this.done.emit();
    } catch (problem) {
      // Registered already, in another tab: show the page.
      if (codeOf(problem) === 'already_maalem') this.done.emit();
      else this.error.set(problemText(codeOf(problem)));
    } finally {
      this.busy.set(false);
    }
  }
}
