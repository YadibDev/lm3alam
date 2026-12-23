import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AuthService } from '../auth/auth.service';
import { hasChosenLanguage, language, setLanguage } from '../texts/texts';
import { Api } from './api';
import { JobListItem } from './types';

/** Who is signed in (from the login), and their newest active job (for "Mes travaux"). */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly api = inject(Api);
  private readonly auth = inject(AuthService);
  private readonly jobs = signal<JobListItem[]>([]);

  readonly me = this.auth.currentUser;
  readonly signedIn = computed(() => this.me() !== null);
  /** Newest active job first. Empty when signed out. */
  readonly activeJobs = computed(() => (this.signedIn() ? this.jobs() : []));
  readonly activeJob = computed(() => this.activeJobs()[0] ?? null);

  constructor() {
    // The language chosen on this browser is kept in the account too.
    effect(() => {
      const chosen = language();
      const user = this.me();
      if (!user?.profile_complete || !user.phone || user.language === chosen) return;
      const profile = { full_name: user.full_name, phone: user.phone, language: chosen };
      untracked(() => this.auth.saveProfile(profile).subscribe({ error: () => undefined }));
    });
  }

  async load(): Promise<void> {
    try {
      const user = await firstValueFrom(this.auth.loadSession());
      if (user?.profile_complete && !hasChosenLanguage()) setLanguage(user.language);
      await this.refreshJobs();
    } catch {
      // the server does not answer: the pages show their own errors
    }
  }

  /** The server says the session is over. */
  signOut(): void {
    this.auth.forget();
    this.jobs.set([]);
  }

  async refreshJobs(): Promise<void> {
    if (!this.me()) return;
    try {
      this.jobs.set(await this.api.get<JobListItem[]>('/jobs?state=active'));
    } catch {
      // the header keeps the last list; pages show their own errors
    }
  }
}
