import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import type * as Leaflet from 'leaflet';

import { texts } from '../texts/texts';
import { MOROCCO_VIEW } from './places';

export interface LatLngValue {
  lat: number;
  lng: number;
}

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const HOUSE =
  '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';

/**
 * The only map of the website (Leaflet with OpenStreetMap, with its credit line).
 * Shows the house; can let the user move it; can show the maalem on the way.
 * Without a house yet (lat and lng null) it shows the whole of Morocco.
 */
@Component({
  selector: 'app-place-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Leaflet places its tiles and buttons left to right: the map stays so in Arabic.
  template: `<div
      class="map"
      dir="ltr"
      [attr.role]="movable() ? 'application' : 'img'"
      [attr.aria-label]="movable() ? label() + '. ' + t.map.keys : label()"
    ></div>
    @if (failed()) {
      <p class="failed small muted">{{ t.page.error }}</p>
    }`,
  styles: `
    :host {
      position: relative;
      isolation: isolate; /* the layers of Leaflet (z-index 400 to 1000) stay under the chat */
      display: block;
      background: var(--strip);
    }
    .map {
      position: absolute;
      inset: 0;
    }
    .failed {
      position: absolute;
      inset: auto 0 8px;
      text-align: center;
    }
  `,
})
export class PlaceMap {
  /** The house; null while it is not placed yet. */
  readonly lat = input.required<number | null>();
  readonly lng = input.required<number | null>();
  /** The user can touch the map, pull the house or use the keyboard to move it. */
  readonly movable = input(false);
  readonly maalem = input<LatLngValue | null>(null);
  readonly maalemPhoto = input<string | null>(null);
  /** How close the map shows the house (and comes, touch after touch, from far away). */
  readonly zoom = input(15);
  readonly label = input<string>(texts.newJob.mapLabel);
  readonly moved = output<LatLngValue>();

  protected readonly t = texts;
  protected readonly failed = signal(false);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly ready = signal<typeof Leaflet | null>(null);
  private map: Leaflet.Map | null = null;
  private home: Leaflet.Marker | null = null;
  private worker: Leaflet.Marker | null = null;
  private route: Leaflet.Polyline | null = null;
  /** Shows the house (and the maalem) again; called after each drawing and when the box changes size. */
  private refit: (() => void) | null = null;
  private resize: ResizeObserver | null = null;
  /** The last point the user chose on the map, and how close to come there. */
  private chosen: LatLngValue | null = null;
  private chosenZoom: number | null = null;

  constructor() {
    afterNextRender(() => void this.start());
    inject(DestroyRef).onDestroy(() => {
      this.resize?.disconnect();
      this.map?.remove();
    });

    effect(() => {
      const L = this.ready();
      const lat = this.lat();
      const lng = this.lng();
      const home: LatLngValue | null = lat === null || lng === null ? null : { lat, lng };
      const maalem = this.maalem();
      if (!L || !this.map) return;
      this.draw(L, home, maalem, this.maalemPhoto());
    });
  }

  private async start(): Promise<void> {
    try {
      const module = await import('leaflet');
      const L = ((module as unknown as { default?: typeof Leaflet }).default ??
        module) as typeof Leaflet;
      const element = (this.host.nativeElement as HTMLElement).querySelector('.map') as HTMLElement;
      const movable = this.movable();
      const lat = this.lat();
      const lng = this.lng();
      const placed = lat !== null && lng !== null;
      this.map = L.map(element, {
        center: placed ? [lat, lng] : [MOROCCO_VIEW.lat, MOROCCO_VIEW.lng],
        zoom: placed ? this.zoom() : MOROCCO_VIEW.zoom,
        zoomControl: false, // added below, with names in the language of the page
        attributionControl: true,
        scrollWheelZoom: false,
        dragging: movable,
        touchZoom: movable,
        doubleClickZoom: false, // a touch already comes closer (see choose)
        boxZoom: false,
        keyboard: movable, // arrows move the map, + and − zoom, Enter places the house
      });
      this.map.attributionControl.setPrefix(false);
      L.tileLayer(TILES, { maxZoom: 19, attribution: CREDIT }).addTo(this.map);
      if (movable) {
        L.control
          .zoom({ zoomInTitle: texts.map.zoomIn, zoomOutTitle: texts.map.zoomOut })
          .addTo(this.map);
        this.map.on('click', (event: Leaflet.LeafletMouseEvent) => this.choose(event.latlng, true));
        element.addEventListener('keydown', (event: KeyboardEvent) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          this.choose(this.map!.getCenter(), true);
        });
      }
      // The box can get its final size after the map started (fonts, the page layout).
      if (typeof ResizeObserver !== 'undefined') {
        this.resize = new ResizeObserver(() => {
          this.map?.invalidateSize();
          this.refit?.();
        });
        this.resize.observe(element);
      }
      this.ready.set(L);
    } catch {
      this.failed.set(true);
    }
  }

  /**
   * The user chose a point: tell the page, which moves the house there or refuses (outside Morocco).
   * From far away a touch also comes closer, so that the town comes first, then the street.
   */
  private choose(at: LatLngValue, comeCloser: boolean): void {
    const zoom = this.map!.getZoom();
    this.chosen = { lat: at.lat, lng: at.lng };
    this.chosenZoom = comeCloser && zoom < this.zoom() ? Math.min(zoom + 4, this.zoom()) : zoom;
    this.moved.emit(this.chosen);
  }

  private draw(
    L: typeof Leaflet,
    home: LatLngValue | null,
    maalem: LatLngValue | null,
    photo: string | null,
  ): void {
    const map = this.map!;
    if (!home) {
      this.home?.remove();
      this.home = null;
      this.refit = null;
      return;
    }
    if (!this.home) {
      this.home = L.marker([home.lat, home.lng], {
        icon: L.divIcon({
          className: 'map-pin pin-home',
          html: `<span class="pin-head">${HOUSE}</span><span class="pin-tail"></span>`,
          iconSize: [52, 64],
          iconAnchor: [26, 64],
        }),
        draggable: this.movable(),
        keyboard: false,
        title: texts.map.home,
        alt: texts.map.home,
      }).addTo(map);
      this.home.on('dragend', () => this.choose(this.home!.getLatLng(), false));
    } else {
      this.home.setLatLng([home.lat, home.lng]);
    }

    if (maalem) {
      const face = photo ? `<img src="${encodeURI(photo)}" alt="" width="44" height="44">` : '';
      if (!this.worker) {
        this.worker = L.marker([maalem.lat, maalem.lng], {
          icon: L.divIcon({
            className: 'map-pin pin-maalem',
            html: `<span class="pin-head">${face}</span><span class="pin-tail"></span>`,
            iconSize: [56, 66],
            iconAnchor: [28, 66],
          }),
          keyboard: false,
          title: texts.map.maalem,
          alt: texts.map.maalem,
        }).addTo(map);
        this.route = L.polyline(
          [
            [maalem.lat, maalem.lng],
            [home.lat, home.lng],
          ],
          { color: '#1E46B8', weight: 6, opacity: 1, interactive: false },
        ).addTo(map);
      } else {
        this.worker.setLatLng([maalem.lat, maalem.lng]);
        this.route?.setLatLngs([
          [maalem.lat, maalem.lng],
          [home.lat, home.lng],
        ]);
      }
      const bounds = L.latLngBounds([
        [maalem.lat, maalem.lng],
        [home.lat, home.lng],
      ]);
      // The pins stand above their point: more room at the top.
      this.refit = () =>
        map.fitBounds(bounds, {
          paddingTopLeft: [40, 84],
          paddingBottomRight: [40, 24],
          maxZoom: 16,
        });
    } else {
      this.worker?.remove();
      this.route?.remove();
      this.worker = null;
      this.route = null;
      this.refit = () => map.setView([home.lat, home.lng], map.getZoom());
      // Where the user touched: as close as chosen. Elsewhere (the phone's position): close to the house.
      const touched = this.chosen?.lat === home.lat && this.chosen?.lng === home.lng;
      map.setView(
        [home.lat, home.lng],
        touched && this.chosenZoom !== null ? this.chosenZoom : this.zoom(),
      );
      return;
    }
    this.refit();
  }
}
