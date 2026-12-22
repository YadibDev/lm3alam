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
 */
@Component({
  selector: 'app-place-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Leaflet places its tiles and buttons left to right: the map stays so in Arabic.
  template: `<div class="map" dir="ltr" role="img" [attr.aria-label]="label()"></div>
    @if (failed()) {
      <p class="failed small muted">{{ t.page.error }}</p>
    }`,
  styles: `
    :host {
      position: relative;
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
  readonly lat = input.required<number>();
  readonly lng = input.required<number>();
  /** The user can touch the map or pull the house to move it. */
  readonly movable = input(false);
  readonly maalem = input<LatLngValue | null>(null);
  readonly maalemPhoto = input<string | null>(null);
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

  constructor() {
    afterNextRender(() => void this.start());
    inject(DestroyRef).onDestroy(() => {
      this.resize?.disconnect();
      this.map?.remove();
    });

    effect(() => {
      const L = this.ready();
      const home: LatLngValue = { lat: this.lat(), lng: this.lng() };
      const maalem = this.maalem();
      if (!L || !this.map) return;
      this.draw(L, home, maalem, this.maalemPhoto());
    });
  }

  private async start(): Promise<void> {
    try {
      const module = await import('leaflet');
      const L = ((module as unknown as { default?: typeof Leaflet }).default ?? module) as typeof Leaflet;
      const element = (this.host.nativeElement as HTMLElement).querySelector('.map') as HTMLElement;
      const movable = this.movable();
      this.map = L.map(element, {
        center: [this.lat(), this.lng()],
        zoom: this.zoom(),
        zoomControl: false, // added below, with names in the language of the page
        attributionControl: true,
        scrollWheelZoom: false,
        dragging: movable,
        touchZoom: movable,
        doubleClickZoom: movable,
        boxZoom: false,
        keyboard: false,
      });
      this.map.attributionControl.setPrefix(false);
      L.tileLayer(TILES, { maxZoom: 19, attribution: CREDIT }).addTo(this.map);
      if (movable) {
        L.control.zoom({ zoomInTitle: texts.map.zoomIn, zoomOutTitle: texts.map.zoomOut }).addTo(this.map);
        this.map.on('click', (event: Leaflet.LeafletMouseEvent) => {
          this.moved.emit({ lat: event.latlng.lat, lng: event.latlng.lng });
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

  private draw(L: typeof Leaflet, home: LatLngValue, maalem: LatLngValue | null, photo: string | null): void {
    const map = this.map!;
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
      this.home.on('dragend', () => {
        const at = this.home!.getLatLng();
        this.moved.emit({ lat: at.lat, lng: at.lng });
      });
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
      this.refit = () => map.fitBounds(bounds, { paddingTopLeft: [40, 84], paddingBottomRight: [40, 24], maxZoom: 16 });
    } else {
      this.worker?.remove();
      this.route?.remove();
      this.worker = null;
      this.route = null;
      this.refit = () => map.setView([home.lat, home.lng], map.getZoom());
    }
    this.refit();
  }
}
