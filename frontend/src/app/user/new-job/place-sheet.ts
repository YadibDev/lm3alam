import { ChangeDetectionStrategy, Component, ElementRef, input, output, signal, viewChild } from '@angular/core';

import { Icon } from '../../base/icon';
import { JobDraft } from '../../base/jobDraft';
import { PlaceMap } from '../../base/place-map';
import { inAgadir, myPosition, nearestArea, Point } from '../../base/places';
import { Area } from '../../base/types';
import { nameOf, texts } from '../../texts/texts';

type Place = NonNullable<JobDraft['place']>;

/** "Changer": the hay list, the phone's position, a pin to move, and "Rue, immeuble, étage". */
@Component({
  selector: 'app-place-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, PlaceMap],
  template: `
    <dialog #dialog class="sheet" aria-labelledby="place-title" (close)="isOpen.set(false)">
      @if (isOpen() && edited(); as place) {
        <h2 id="place-title">{{ t.newJob.chooseArea }}</h2>
        <button type="button" class="btn btn-outline full locate" [disabled]="locating()" (click)="locate()">
          <app-icon [name]="locating() ? 'loader' : 'locate'" [class.spin]="locating()" />
          {{ locating() ? t.newJob.locating : t.newJob.useMyPosition }}
        </button>
        @if (note()) {
          <p class="small red" role="alert">{{ note() }}</p>
        }
        <fieldset class="areas">
          <legend class="visually-hidden">{{ t.newJob.chooseArea }}</legend>
          @for (area of areas(); track area.name) {
            <label class="area" [class.on]="place.areaName === area.name">
              <input type="radio" name="area" [checked]="place.areaName === area.name" (change)="pick(area)" />
              {{ nameOf(area) }}
            </label>
          }
        </fieldset>
        <p class="small muted">{{ t.newJob.movePin }}</p>
        <app-place-map class="map" [lat]="place.lat" [lng]="place.lng" [movable]="true" [zoom]="15" (moved)="moved($event)" />
        <div class="field">
          <label for="address-note" class="field-label">{{ t.newJob.addressNote }}</label>
          <input
            id="address-note"
            class="input"
            dir="auto"
            maxlength="200"
            autocomplete="street-address"
            aria-describedby="address-note-hint"
            [value]="place.note"
            (input)="typed($event)"
          />
          <p id="address-note-hint" class="small muted">{{ t.newJob.addressNoteHint }}</p>
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn btn-main" (click)="save()">{{ t.newJob.continue }}</button>
          <button type="button" class="btn" (click)="dialog.close()">{{ t.problem.close }}</button>
        </div>
      }
    </dialog>
  `,
  styles: `
    dialog[open] {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .areas {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .area {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 52px;
      padding: 0 14px;
      border: 2px solid var(--line);
      border-radius: var(--radius);
      font-weight: 500;
      cursor: pointer;
    }
    .area.on {
      border-color: var(--blue);
      background: var(--blue-soft);
    }
    .area input {
      width: 22px;
      height: 22px;
      margin: 0;
      accent-color: var(--blue);
    }
    .map {
      height: 220px;
      border-radius: var(--radius);
      overflow: hidden;
    }
  `,
})
export class PlaceSheet {
  readonly areas = input<Area[]>([]);
  readonly placeChange = output<Place>();

  protected readonly t = texts;
  protected readonly nameOf = nameOf;
  protected readonly isOpen = signal(false);
  protected readonly edited = signal<Place | null>(null);
  protected readonly locating = signal(false);
  protected readonly note = signal<string | null>(null);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(place: Place | null): void {
    const first = this.areas()[0];
    this.edited.set(place ?? (first ? { areaName: first.name, lat: first.lat, lng: first.lng, note: '' } : null));
    this.note.set(null);
    this.isOpen.set(true);
    this.dialog().nativeElement.showModal();
  }

  protected pick(area: Area): void {
    this.edited.update((place) => place && { ...place, areaName: area.name, lat: area.lat, lng: area.lng });
  }

  protected moved(point: Point): void {
    if (!inAgadir(point)) {
      this.note.set(texts.errors.outside_area);
      return;
    }
    this.note.set(null);
    const area = nearestArea(this.areas(), point);
    this.edited.update((place) => place && { ...place, lat: point.lat, lng: point.lng, areaName: area?.name ?? place.areaName });
  }

  protected typed(event: Event): void {
    const note = (event.target as HTMLInputElement).value;
    this.edited.update((place) => place && { ...place, note });
  }

  protected async locate(): Promise<void> {
    this.locating.set(true);
    this.note.set(null);
    try {
      const point = await myPosition();
      if (inAgadir(point)) this.moved(point);
      else this.note.set(texts.newJob.positionFar);
    } catch {
      this.note.set(texts.newJob.positionRefused);
    } finally {
      this.locating.set(false);
    }
  }

  protected save(): void {
    const place = this.edited();
    if (place) this.placeChange.emit(place);
    this.dialog().nativeElement.close();
  }
}
