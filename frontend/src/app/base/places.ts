import type { City } from './types';

export interface Point {
  lat: number;
  lng: number;
}

/** The whole of Morocco, the Sahara included, before a place is chosen. */
export const MOROCCO_VIEW = { lat: 29.3, lng: -8.8, zoom: 5 };

export function kmBetween(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Is the point inside the outline of GET /places? The same ray casting as the server (geo.in_morocco). */
export function inMorocco(point: Point, outline: readonly (readonly [number, number])[]): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [latI, lngI] = outline[i];
    const [latJ, lngJ] = outline[j];
    if (latI > point.lat !== latJ > point.lat) {
      const crossing = lngI + ((point.lat - latI) * (lngJ - lngI)) / (latJ - latI);
      if (point.lng < crossing) inside = !inside;
    }
  }
  return inside;
}

/** The town that names a place: the nearest one, as the server does. */
export function nearestCity(cities: City[], point: Point): City | null {
  let best: City | null = null;
  let bestKm = Infinity;
  for (const city of cities) {
    const km = kmBetween(point, city);
    if (km < bestKm) {
      best = city;
      bestKm = km;
    }
  }
  return best;
}

/** The phone's position. Needs HTTPS (or localhost) and the user's yes. */
export function myPosition(timeoutMs = 10000): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation)
      return reject(new Error('no geolocation'));
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      (error) => reject(error),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}
