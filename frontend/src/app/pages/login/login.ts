import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AuthFrame } from '../../auth-frame/auth-frame';
import { AuthService } from '../../auth/auth.service';
import { nextParams, safeNext } from '../../auth/next';
import { Api } from '../../base/api';
import { JobDrafts } from '../../base/jobDraft';
import { PlaceList } from '../../base/place-list';
import { Session } from '../../base/session';
import { Trade, TradesResponse } from '../../base/types';
import { nameOf, texts } from '../../texts/texts';

/** `/login`, and `/register` with `register`: Google, or an email and a password. */
@Component({
  selector: 'app-login',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AuthFrame, ReactiveFormsModule, RouterLink],
  styleUrl: './login.css',
  templateUrl: './login.html',
})
export class Login implements OnInit {
  /** Route data. */
  readonly register = input(false);

  protected readonly t = texts;
  private readonly query = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly api = inject(Api);
  private readonly drafts = inject(JobDrafts);
  private readonly places = inject(PlaceList);
  private readonly trades = signal<Trade[]>([]);
  private readonly showDraft = signal(false);

  private readonly auth = inject(AuthService);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  private readonly next = safeNext(this.query.get('next'));
  protected readonly keepNext = nextParams(this.next);
  /** The server brings the user back to `next` after Google. */
  protected readonly googleLink = '/api/auth/google/login?' + new URLSearchParams(this.keepNext);

  protected readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^\s*[^@\s]+@[^@\s]+\.[^@\s]+\s*$/)],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        (control) => (this.register() && control.value.length < 8 ? { short: true } : null),
      ],
    }),
  });
  protected readonly busy = signal(false);
  protected readonly failed = signal<string | null>(null);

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

  protected showError(field: 'email' | 'password'): boolean {
    const control = this.form.controls[field];
    return control.invalid && control.touched;
  }

  protected async submit(): Promise<void> {
    if (this.busy()) return;
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      const first = this.form.controls.email.invalid ? 'email' : 'password';
      this.host.nativeElement.querySelector<HTMLInputElement>(`#${first}`)?.focus();
      return;
    }
    this.busy.set(true);
    this.failed.set(null);
    const { email, password } = this.form.getRawValue();
    try {
      await firstValueFrom(
        this.auth.signIn(this.register() ? 'register' : 'login', email.trim(), password),
      );
      await this.session.load(); // the language of the account and "Mes travaux", as after Google
      // A new account goes to the profile form first (finishProfileGuard).
      await this.router.navigateByUrl(this.next, { replaceUrl: true });
    } catch (problem) {
      const errors: Record<number, string> = {
        401: texts.login.wrong,
        409: texts.login.taken,
        422: texts.login.refused,
        429: texts.login.tooMany,
      };
      const status = problem instanceof HttpErrorResponse ? problem.status : 0;
      this.failed.set(errors[status] ?? texts.login.failed);
    } finally {
      this.busy.set(false);
    }
  }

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
