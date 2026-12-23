import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../auth/auth.service';
import { Api, ApiError } from '../../base/api';
import { amount, phoneNumber } from '../../base/format';
import { Header } from '../../base/header';
import { Icon } from '../../base/icon';
import { Avatar, TradeIcon } from '../../base/icons';
import { Layout } from '../../base/layout';
import { PageState } from '../../base/page-state';
import { Session } from '../../base/session';
import { JobListItem } from '../../base/types';
import {
  errorText,
  Language,
  language,
  LANGUAGE_NAMES,
  nameOf,
  setLanguage,
  texts,
} from '../../texts/texts';
import { ProfileForm } from '../profile-form/profile-form';

/** Route `/account`: who I am, my jobs, my settings. */
@Component({
  selector: 'app-account',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Avatar, Header, Icon, NgTemplateOutlet, PageState, ProfileForm, RouterLink, TradeIcon],
  styleUrl: './account.css',
  templateUrl: './account.html',
})
export class Account implements OnInit {
  protected readonly t = texts;
  protected readonly nameOf = nameOf;
  protected readonly language = language;
  protected readonly languages: readonly Language[] = ['fr', 'ar'];
  protected readonly names = LANGUAGE_NAMES;
  protected readonly layout = inject(Layout);
  private readonly auth = inject(AuthService);
  private readonly api = inject(Api);
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  readonly user = this.auth.currentUser;
  readonly logoutFailed = this.auth.logoutFailed;
  protected readonly phone = computed(() => phoneNumber(this.user()?.phone ?? ''));

  private readonly pastJobs = signal<JobListItem[] | null>(null);
  protected readonly jobsError = signal<string | null>(null);
  private readonly dates = computed(
    () =>
      new Intl.DateTimeFormat(language() === 'ar' ? 'ar-MA' : 'fr-FR', {
        day: 'numeric',
        month: 'long',
        timeZone: 'Africa/Casablanca',
      }),
  );
  /** The job of now first, then the past ones; null while loading. */
  protected readonly jobs = computed(() => {
    const past = this.pastJobs();
    if (!past) return null;
    const ended = new Set(past.map((job) => job.id)); // it may have ended since the header asked
    const active = this.session.activeJobs().filter((job) => !ended.has(job.id));
    return [
      ...active.map((job) => this.row(job, texts.account.now)),
      ...past.map((job) => this.row(job, this.ending(job))),
    ];
  });

  /** On a phone the settings are under the jobs: a long list starts short. */
  protected readonly FIRST = 5;
  protected readonly showAll = signal(false);

  protected readonly editing = signal(false);
  private readonly editSheet = viewChild.required<ElementRef<HTMLDialogElement>>('editSheet');
  private readonly languageSheet =
    viewChild.required<ElementRef<HTMLDialogElement>>('languageSheet');

  ngOnInit(): void {
    void this.loadJobs();
  }

  protected async loadJobs(): Promise<void> {
    this.jobsError.set(null);
    try {
      this.pastJobs.set(await this.api.get<JobListItem[]>('/jobs?state=past'));
    } catch (error) {
      this.jobsError.set(errorText(error instanceof ApiError ? error.code : 'generic'));
    }
  }

  protected edit(): void {
    this.editing.set(true); // a new form each time, with the saved values
    this.editSheet().nativeElement.showModal();
  }

  protected openLanguages(): void {
    this.languageSheet().nativeElement.showModal();
  }

  /** The session keeps the choice in the account too. */
  protected choose(next: Language): void {
    setLanguage(next);
    this.languageSheet().nativeElement.close();
  }

  logout(): void {
    this.auth.logout().subscribe({
      next: () => void this.router.navigateByUrl('/login'),
      error: () => undefined, // logoutFailed shows it
    });
  }

  private row(job: JobListItem, word: string | null) {
    const price = job.amount_paid ?? job.agreed_price ?? job.visit_price;
    return {
      job,
      date: this.dates().format(new Date(job.created_at)),
      /** Said in place of the price: "En cours", "Annulée"... */
      word: word ?? (price === null ? '–' : null),
      price: price === null ? '' : amount(price),
    };
  }

  private ending(job: JobListItem): string | null {
    if (job.status === 'cancelled') return texts.account.cancelled;
    return job.status === 'expired' ? texts.account.expired : null;
  }
}
