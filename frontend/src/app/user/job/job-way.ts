import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { Api, ApiError, newKey } from '../../base/api';
import { minutesSince, minutesUntil, phoneNumber, timeOfDay } from '../../base/format';
import { Header } from '../../base/header';
import { Icon } from '../../base/icon';
import { Minutes } from '../../base/minutes';
import { JobSteps, STEP_OF } from '../../base/job-steps';
import { Avatar } from '../../base/icons';
import { Layout } from '../../base/layout';
import { PlaceMap } from '../../base/place-map';
import { Job } from '../../base/types';
import { errorText, nameOf, texts, workers } from '../../texts/texts';

const LATE_MINUTES = 20;

/** A chosen maalem: on the way (or late), at the house, working. */
@Component({
  selector: 'app-job-way',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Minutes, NgTemplateOutlet, RouterLink, Header, Icon, Avatar, PlaceMap, JobSteps],
  templateUrl: './job-way.html',
  styleUrl: './job-way.css',
})
export class JobWay {
  readonly job = input.required<Job>();
  readonly now = input.required<number>();
  readonly cancel = output<void>();
  readonly changed = output<Job>();

  protected readonly t = texts;
  protected readonly layout = inject(Layout);
  private readonly api = inject(Api);
  private readonly problemSheet = viewChild.required<ElementRef<HTMLDialogElement>>('problemSheet');
  private readonly finishSheet = viewChild.required<ElementRef<HTMLDialogElement>>('finishSheet');

  protected readonly name = computed(() => this.job().maalem?.name ?? '');
  protected readonly phone = computed(() => this.job().maalem?.phone ?? null);
  protected readonly phoneText = computed(() => (this.phone() ? phoneNumber(this.phone()!) : ''));
  /** Same point, same object: the map is not drawn again when a fresh copy of the job comes. */
  protected readonly maalemPoint = computed(
    () => {
      const maalem = this.job().maalem;
      return this.job().status === 'assigned' && maalem?.lat != null && maalem.lng != null
        ? { lat: maalem.lat, lng: maalem.lng }
        : null;
    },
    { equal: (a, b) => a?.lat === b?.lat && a?.lng === b?.lng },
  );
  protected readonly minutes = computed(() =>
    this.job().arrives_at ? minutesUntil(this.job().arrives_at!, 0, this.now()) : 0,
  );
  protected readonly lateBy = computed(() => {
    const job = this.job();
    return job.arrives_at
      ? Math.max(job.late_minutes, minutesSince(job.arrives_at, 0, this.now()))
      : 0;
  });
  protected readonly late = computed(
    () => this.job().status === 'assigned' && (this.job().is_late || this.lateBy() >= LATE_MINUTES),
  );
  protected readonly step = computed(() => STEP_OF[this.job().status] ?? 0);
  protected readonly trade = computed(() => workers(this.job().trade.id, 1));
  protected readonly arrivesAt = computed(() =>
    this.job().arrives_at ? timeOfDay(this.job().arrives_at!) : '',
  );
  /** "Visite acceptée : 50 DH" or "Prix accepté : 180 DH", with its sentence. */
  protected readonly deal = computed(() => {
    const job = this.job();
    if (job.agreed_price !== null) {
      return {
        title: texts.job.fixedAccepted(job.agreed_price),
        text: texts.job.fixedExplain(this.name(), job.parts_included ?? false),
      };
    }
    if (job.visit_price !== null)
      return {
        title: texts.job.visitAccepted(job.visit_price),
        text: texts.job.visitExplain(this.name()),
      };
    return null;
  });

  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly shareNote = signal<string | null>(null);
  private againKey = newKey();

  protected openProblem(): void {
    this.problemSheet().nativeElement.showModal();
  }

  protected cancelFromSheet(): void {
    this.problemSheet().nativeElement.close();
    this.cancel.emit();
  }

  /** "Saïd est arrivé": the job is at step 2, "Sur place". */
  protected async arrived(): Promise<void> {
    await this.move('arrived');
  }

  protected openFinish(): void {
    this.error.set(null);
    this.finishSheet().nativeElement.showModal();
  }

  /** "Oui, c'est terminé": the finish page comes next (amount paid, stars). */
  protected async finished(): Promise<void> {
    if (await this.move('finished')) this.finishSheet().nativeElement.close();
  }

  /** The user may say it too, when the maalem forgets (POST /jobs/:id/arrived, /finished). */
  private async move(step: 'arrived' | 'finished'): Promise<boolean> {
    if (this.busy()) return false;
    this.busy.set(true);
    this.error.set(null);
    try {
      this.changed.emit(await this.api.post<Job>(`/jobs/${this.job().id}/${step}`));
      return true;
    } catch (problem) {
      this.error.set(errorText(problem instanceof ApiError ? problem.code : 'generic'));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  /** Problem table: the maalem is 20 minutes late → the same job goes out again (rule 15). */
  protected async searchOther(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const fresh = await this.api.post<Job>(
        `/jobs/${this.job().id}/cancel`,
        { reason: 'late', send_again: true },
        { idempotencyKey: this.againKey },
      );
      this.problemSheet().nativeElement.close();
      this.againKey = newKey();
      this.changed.emit(fresh);
    } catch (problem) {
      this.error.set(errorText(problem instanceof ApiError ? problem.code : 'generic'));
    } finally {
      this.busy.set(false);
    }
  }

  /** "Partager": the phone's share menu, or WhatsApp. */
  protected async share(): Promise<void> {
    const job = this.job();
    const text = texts.job.shareText(
      this.name(),
      nameOf(job.trade).toLowerCase(),
      this.arrivesAt(),
    );
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text });
      } catch {
        // closed by the user
      }
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  }
}
