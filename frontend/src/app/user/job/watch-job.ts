import { DestroyRef, effect, inject, Signal, signal } from '@angular/core';

import { Api, ApiError } from '../../base/api';
import { clockOffset } from '../../base/format';
import { onJobChanged } from '../../base/job-changes';
import { Session } from '../../base/session';
import { Job } from '../../base/types';
import { errorText, texts } from '../../texts/texts';

const FINAL = new Set(['closed', 'cancelled', 'expired']);

export interface JobWatch {
  readonly job: Signal<Job | null>;
  /** Only when the page cannot show the job at all. */
  readonly error: Signal<string | null>;
  /** "Now" on the server clock, moved every 5 seconds. */
  readonly now: Signal<number>;
  reload(): Promise<void>;
  /** A fresh job from an answer of the server (after a press). */
  set(job: Job): void;
}

/**
 * Loads a job and keeps it fresh (new offers, the maalem arrived, a final price...).
 * Must be called in a component constructor.
 */
export function watchJob(jobId: Signal<number>): JobWatch {
  const api = inject(Api);
  const session = inject(Session);
  const job = signal<Job | null>(null);
  const error = signal<string | null>(null);
  const now = signal(Date.now());
  let offset = 0;
  let last = Promise.resolve();

  const set = (fresh: Job) => {
    offset = clockOffset(fresh.server_time);
    now.set(Date.now() + offset);
    const old = job();
    job.set(fresh);
    error.set(null);
    // The header badge (number of offers) and "Mes travaux".
    if (old && (old.status !== fresh.status || old.offers_count !== fresh.offers_count))
      void session.refreshJobs();
  };

  const load = async () => {
    const id = jobId();
    try {
      const fresh = await api.get<Job>(`/jobs/${id}`);
      if (id === jobId()) set(fresh);
    } catch (problem) {
      // A lost connection keeps the last job on screen (the red bar says it); anything else is shown.
      const code = problem instanceof ApiError ? problem.code : 'generic';
      if (code !== 'network' || !job())
        error.set(errorText(code === 'not_found' ? 'not_found' : code) || texts.page.error);
    }
  };
  /** One after the other, so an older answer never replaces a newer one. */
  const reload = () => (last = last.then(load));

  effect((onCleanup) => {
    const id = jobId();
    job.set(null);
    error.set(null);
    void reload();
    // A closed, cancelled or expired job does not change any more: no need to ask again.
    onCleanup(onJobChanged(id, () => FINAL.has(job()?.status ?? '') || reload()));
  });

  const tick = setInterval(() => now.set(Date.now() + offset), 5000);
  inject(DestroyRef).onDestroy(() => clearInterval(tick));

  return { job, error, now, reload, set };
}
