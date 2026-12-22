import { computed, inject, Injectable, signal } from '@angular/core';

import { Api, ApiError } from './api';
import { JobListItem } from './types';

export interface Me {
  id: number;
  name: string;
  first_name: string;
  photo_url: string | null;
}

/**
 * Who is signed in, and their newest active job (for "Mes travaux").
 * STAND-IN: person 1 replaces `load`, `signInAs` and `signOut` with the real login.
 */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly api = inject(Api);

  readonly me = signal<Me | null>(null);
  readonly signedIn = computed(() => this.me() !== null);
  /** Newest active job first. Empty when signed out. */
  readonly activeJobs = signal<JobListItem[]>([]);
  readonly activeJob = computed(() => this.activeJobs()[0] ?? null);

  async load(): Promise<void> {
    if (!this.api.devUser()) {
      this.me.set(null);
      return;
    }
    try {
      this.me.set(await this.api.get<Me>('/dev/me'));
      await this.refreshJobs();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) this.api.setDevUser(null);
      this.me.set(null);
    }
  }

  async signInAs(userId: number): Promise<void> {
    this.api.setDevUser(userId);
    await this.load();
  }

  signOut(): void {
    this.api.setDevUser(null);
    this.me.set(null);
    this.activeJobs.set([]);
  }

  async refreshJobs(): Promise<void> {
    if (!this.me()) return;
    try {
      this.activeJobs.set(await this.api.get<JobListItem[]>('/jobs?state=active'));
    } catch {
      // the header keeps the last list; pages show their own errors
    }
  }
}
