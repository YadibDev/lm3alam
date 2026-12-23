import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { AuthFrame } from '../../auth-frame/auth-frame';
import { nextParams, safeNext } from '../../auth/next';
import { Api } from '../../base/api';
import { JobDrafts } from '../../base/jobDraft';
import { PlaceList } from '../../base/place-list';
import { Trade, TradesResponse } from '../../base/types';
import { nameOf, texts } from '../../texts/texts';

@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AuthFrame],
  styleUrl: './login.css',
  templateUrl: './login.html',
})
export class Login implements OnInit {
  protected readonly t = texts;
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly api = inject(Api);
  private readonly drafts = inject(JobDrafts);
  private readonly places = inject(PlaceList);
  private readonly trades = signal<Trade[]>([]);
  private readonly showDraft = signal(false);

  /** The server brings the user back to `next` after Google. */
  protected readonly googleLink =
    '/api/auth/google/login?' + new URLSearchParams(nextParams(safeNext(this.query.get('next'))));

  protected readonly error = computed(() => {
    const code = this.query.get('error');
    if (!code) return null;
    const errors = texts.login.errors as Readonly<Record<string, string>>;
    return errors[code] ?? texts.login.errors.oauth;
  });

  /** The job that waits for the login: "Plombier · Fuite d’eau · 170 DH · 1 photo · message vocal" */
  protected readonly summary = computed(() => {
    const draft = this.drafts.draft();
    if (!this.showDraft() || !draft.tradeId) return null;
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

  async ngOnInit(): Promise<void> {
    await this.drafts.restore();
    if (!this.drafts.sendAfterLogin) return;
    // without the names, the summary still shows the price
    const [catalog] = await Promise.all([
      this.api.get<TradesResponse>('/trades').catch(() => null),
      this.places.load().catch(() => null),
    ]);
    this.trades.set(catalog?.trades ?? []);
    this.showDraft.set(true);
  }
}
