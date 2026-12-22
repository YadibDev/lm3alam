import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api, ApiError } from '../../base/api';
import { Avatar, Bouch3aybIcon, TradeIcon } from '../../base/icons';
import { Layout } from '../../base/layout';
import { PageState } from '../../base/page-state';
import { Session } from '../../base/session';
import { JobListItem, Trade, TradesResponse } from '../../base/types';
import { errorText, fr } from '../../texts/fr';
import { Icon } from '../../base/icon';

/** Route `/`: choose a trade. */
@Component({
  selector: 'app-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, RouterLink, TradeIcon, Bouch3aybIcon, Avatar, PageState, Icon],
  templateUrl: './home-page.html',
  styleUrl: './home-page.css',
})
export class HomePage implements OnInit {
  protected readonly t = fr;
  protected readonly layout = inject(Layout);
  protected readonly session = inject(Session);
  private readonly api = inject(Api);

  protected readonly trades = signal<Trade[] | null>(null);
  protected readonly error = signal<string | null>(null);

  /** The blue bar: what is happening with the newest active job. */
  protected readonly active = computed(() => {
    const job = this.session.activeJob();
    return job ? { link: activeLink(job), text: activeText(job) } : null;
  });

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error.set(null);
    try {
      const catalog = await this.api.get<TradesResponse>('/trades');
      this.trades.set(catalog.trades);
    } catch (error) {
      this.error.set(error instanceof ApiError ? errorText(error.code) : fr.page.error);
    }
  }
}

function activeLink(job: JobListItem): string {
  return job.status === 'open' && job.offers_count > 0 ? `/jobs/${job.id}/offers` : `/jobs/${job.id}`;
}

function activeText(job: JobListItem): string {
  const name = job.maalem_name ?? '';
  switch (job.status) {
    case 'open':
      return fr.home.activeOpen(job.offers_count);
    case 'assigned':
      return fr.home.activeAssigned(name);
    case 'arrived':
      return job.has_pending_price ? fr.home.activePrice : fr.home.activeArrived(name);
    case 'working':
      return job.has_pending_price ? fr.home.activePrice : fr.home.activeWorking(name);
    default:
      return fr.home.activeFinished;
  }
}
