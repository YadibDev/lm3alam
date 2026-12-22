import { inject, Injectable, signal } from '@angular/core';

import { nameOf } from '../texts/texts';
import { Api } from './api';
import { inMorocco, nearestCity, Point } from './places';
import { PlacesResponse } from './types';

/** The towns and the outline of Morocco (GET /places), loaded once for the whole visit. */
@Injectable({ providedIn: 'root' })
export class PlaceList {
  private readonly api = inject(Api);
  private loading: Promise<PlacesResponse> | null = null;
  readonly value = signal<PlacesResponse | null>(null);

  load(): Promise<PlacesResponse> {
    this.loading ??= this.api.get<PlacesResponse>('/places').then(
      (places) => {
        this.value.set(places);
        return places;
      },
      (error: unknown) => {
        this.loading = null; // try again next time
        throw error;
      },
    );
    return this.loading;
  }

  /** Inside Morocco? Until the list is known the answer is yes: the server checks again. */
  has(point: Point): boolean {
    const places = this.value();
    return places ? inMorocco(point, places.outline) : true;
  }

  /** The town that names this point, as the server will write it. */
  nameAt(point: Point): string {
    return nearestCity(this.value()?.cities ?? [], point)?.name ?? '';
  }

  /** A town name (as the server writes it) in the chosen language. */
  label(name: string): string {
    const city = this.value()?.cities.find((item) => item.name === name);
    return city ? nameOf(city) : name;
  }
}
