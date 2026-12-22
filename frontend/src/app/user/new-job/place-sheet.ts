import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { Icon } from '../../base/icon';
import { JobDraft } from '../../base/jobDraft';
import { PlaceList } from '../../base/place-list';
import { PlaceMap } from '../../base/place-map';
import { myPosition, Point } from '../../base/places';
import { texts } from '../../texts/texts';

type Place = NonNullable<JobDraft['place']>;

/** "Changer": a big map of Morocco to place the house, the phone's position, and "Rue, immeuble, étage". */
@Component({
  selector: 'app-place-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, PlaceMap],
  template: `
    <dialog #dialog class="sheet" aria-labelledby="place-title" (close)="isOpen.set(false)">
      @if (isOpen()) {
        <h2 id="place-title">{{ t.newJob.placeTitle }}</h2>
        <div class="map-head">
          <p class="small muted">{{ point() ? t.newJob.movePin : t.newJob.tapTown }}</p>
          <button type="button" class="link locate" [disabled]="locating()" (click)="locate()">
            <app-icon
              [name]="locating() ? 'loader' : 'locate'"
              [class.spin]="locating()"
              [size]="22"
            />
            {{ locating() ? t.newJob.locating : t.newJob.useMyPosition }}
          </button>
        </div>
        @if (alert()) {
          <p class="small red" role="alert">{{ alert() }}</p>
        }
        <app-place-map
          class="map"
          [lat]="point()?.lat ?? null"
          [lng]="point()?.lng ?? null"
          [movable]="true"
          [zoom]="15"
          (moved)="moved($event)"
        />
        <div class="field">
          <label for="address-note" class="field-label">{{ t.newJob.addressNote }}</label>
          <input
            id="address-note"
            class="input"
            dir="auto"
            maxlength="200"
            autocomplete="street-address"
            aria-describedby="address-note-hint"
            [value]="note()"
            (input)="typed($event)"
          />
          <p id="address-note-hint" class="small muted">{{ t.newJob.addressNoteHint }}</p>
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn btn-main" [disabled]="!point()" (click)="save()">
            {{ t.newJob.continue }}
          </button>
          <button type="button" class="btn" (click)="dialog.close()">{{ t.problem.close }}</button>
        </div>
      }
    </dialog>
  `,
  styles: `
    /* The sheet takes the screen: the map gets all the room left. */
    dialog[open] {
      display: flex;
      flex-direction: column;
      gap: 14px;
      height: 92dvh;
    }
    .map-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px 16px;
      flex-wrap: wrap;
    }
    .locate {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: var(--touch);
    }
    .map {
      flex: 1 1 auto;
      min-height: 280px;
      border-radius: var(--radius);
      overflow: hidden;
    }
    .sheet-actions {
      flex-direction: row;
      margin-top: 6px;
    }
    .btn-main {
      flex: 1;
    }
    @media (min-width: 1024px) {
      dialog[open] {
        width: min(760px, 100%);
        height: min(840px, 92dvh);
      }
    }
  `,
})
export class PlaceSheet {
  readonly placeChange = output<Place>();

  protected readonly t = texts;
  protected readonly isOpen = signal(false);
  /** The house, null until it is placed. */
  protected readonly point = signal<Point | null>(null);
  protected readonly note = signal('');
  protected readonly locating = signal(false);
  protected readonly alert = signal<string | null>(null);
  private readonly places = inject(PlaceList);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(place: Place | null): void {
    this.point.set(place ? { lat: place.lat, lng: place.lng } : null);
    this.note.set(place?.note ?? '');
    this.alert.set(null);
    this.isOpen.set(true);
    this.dialog().nativeElement.showModal();
  }

  protected moved(point: Point): void {
    if (!this.places.has(point)) {
      this.alert.set(texts.errors.outside_area);
      return;
    }
    this.alert.set(null);
    this.point.set(point);
  }

  protected typed(event: Event): void {
    this.note.set((event.target as HTMLInputElement).value);
  }

  protected async locate(): Promise<void> {
    this.locating.set(true);
    this.alert.set(null);
    try {
      const point = await myPosition();
      if (this.places.has(point)) this.point.set(point);
      else this.alert.set(texts.newJob.positionFar);
    } catch {
      this.alert.set(texts.newJob.positionRefused);
    } finally {
      this.locating.set(false);
    }
  }

  protected save(): void {
    const point = this.point();
    if (!point) return;
    this.placeChange.emit({
      areaName: this.places.nameAt(point),
      lat: point.lat,
      lng: point.lng,
      note: this.note(),
    });
    this.dialog().nativeElement.close();
  }
}
