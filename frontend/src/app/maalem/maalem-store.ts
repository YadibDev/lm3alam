import { inject, Injectable, signal } from '@angular/core';

import { Api, ApiError } from '../base/api';
import {
  Application,
  ApplicationsPage,
  Filter,
  FinalPrice,
  JobDetail,
  MaalemMe,
  MyOffer,
  NearbyJob,
  OfferTerms,
} from './types';

/**
 * What the maalem side knows, and its requests. The server decides who the maalem
 * is from the login (`Api` sends it), so nothing here carries an id of a person.
 */
@Injectable({ providedIn: 'root' })
export class MaalemStore {
  private readonly api = inject(Api);

  readonly me = signal<MaalemMe | null>(null);
  readonly jobs = signal<NearbyJob[] | null>(null);
  readonly applications = signal<Application[] | null>(null);
  readonly activeApplication = signal<Application | null>(null);
  readonly filter = signal<Filter>(null);
  /** The `before` of the next page, or null on the last page. */
  readonly next = signal<number | null>(null);
  private refreshed: Promise<void> = Promise.resolve();

  /** Forgets the last maalem: another person may be signed in now. */
  async start(): Promise<void> {
    this.me.set(null);
    this.jobs.set(null);
    this.applications.set(null);
    this.activeApplication.set(null);
    this.filter.set(null);
    await this.loadMe();
  }

  private async loadMe(): Promise<void> {
    this.me.set(await this.api.get<MaalemMe>('/maalem/me'));
  }

  async setAvailable(on: boolean): Promise<void> {
    this.me.set(await this.api.patch<MaalemMe>('/maalem/availability', { is_available: on }));
    await this.refresh();
  }

  /** The newest jobs and offers. One after the other: a change during a request needs a new one. */
  refresh(): Promise<void> {
    const load = async () => {
      await this.loadMe();
      await Promise.all([this.loadJobs(), this.loadApplications(), this.loadActiveApplication()]);
    };
    return (this.refreshed = this.refreshed.then(load, load));
  }

  private async loadJobs(): Promise<void> {
    this.jobs.set(await this.api.get<NearbyJob[]>('/maalem/jobs'));
  }

  private async loadApplications(): Promise<void> {
    const filter = this.filter();
    // Asks for as many as the screen shows, so "Voir plus" is not undone.
    const limit = Math.min(50, Math.max(20, this.applications()?.length ?? 0));
    const page = await this.api.get<ApplicationsPage>(
      `/maalem/offers?limit=${limit}${state(filter)}`,
    );
    if (filter !== this.filter()) return; // an answer for the filter before
    this.applications.set(page.offers);
    this.next.set(page.next);
  }

  private async loadActiveApplication(): Promise<void> {
    if (!this.me()?.is_busy) {
      this.activeApplication.set(null);
      return;
    }
    const page = await this.api.get<ApplicationsPage>('/maalem/offers?limit=1&state=accepted');
    this.activeApplication.set(page.offers[0] ?? null);
  }

  async show(filter: Filter): Promise<void> {
    this.filter.set(filter);
    this.applications.set(null);
    await this.loadApplications();
  }

  async loadMore(): Promise<void> {
    const filter = this.filter();
    const page = await this.api.get<ApplicationsPage>(
      `/maalem/offers?before=${this.next()}${state(filter)}`,
    );
    if (filter !== this.filter()) return;
    this.applications.update((shown) => [...(shown ?? []), ...page.offers]);
    this.next.set(page.next);
  }

  job(id: number): Promise<JobDetail> {
    return this.api.get<JobDetail>(`/maalem/jobs/${id}`);
  }

  /** A new offer, or the new terms of the one that waits. */
  sendOffer(jobId: number, terms: OfferTerms, waiting: MyOffer | null): Promise<MyOffer> {
    return waiting
      ? this.api.patch<MyOffer>(`/maalem/offers/${waiting.id}`, terms)
      : this.api.post<MyOffer>(`/maalem/jobs/${jobId}/offers`, terms);
  }

  /** The chosen maalem moves the job on. Each answers the job as it is now. */
  work(jobId: number, step: 'arrived' | 'start' | 'finish' | 'cancel'): Promise<JobDetail> {
    return this.api.post<JobDetail>(`/maalem/jobs/${jobId}/${step}`);
  }

  sendPrice(jobId: number, price: FinalPrice): Promise<JobDetail> {
    return this.api.post<JobDetail>(`/maalem/jobs/${jobId}/price`, price);
  }

  takePriceBack(jobId: number): Promise<JobDetail> {
    return this.api.delete<JobDetail>(`/maalem/jobs/${jobId}/price`);
  }

  withdraw(offerId: number): Promise<MyOffer> {
    return this.api.post<MyOffer>(`/maalem/offers/${offerId}/withdraw`);
  }
}

const state = (filter: Filter) => (filter ? `&state=${filter}` : '');

export const codeOf = (problem: unknown) =>
  problem instanceof ApiError ? problem.code : 'generic';
