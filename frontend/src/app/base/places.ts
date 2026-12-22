import type { Area } from './types';

export interface Point {
  lat: number;
  lng: number;
}

/** Same numbers as the server settings (area of rule 6). */
export const AGADIR: Point = { lat: 30.42, lng: -9.59 };
export const AREA_RADIUS_KM = 20;

export function kmBetween(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function inAgadir(point: Point): boolean {
  return kmBetween(point, AGADIR) <= AREA_RADIUS_KM;
}

export function nearestArea(areas: Area[], point: Point): Area | null {
  let best: Area | null = null;
  let bestKm = Infinity;
  for (const area of areas) {
    const km = kmBetween(point, area);
    if (km < bestKm) {
      best = area;
      bestKm = km;
    }
  }
  return best;
}

/** The phone's position. Needs HTTPS (or localhost) and the user's yes. */
export function myPosition(timeoutMs = 10000): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return reject(new Error('no geolocation'));
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      (error) => reject(error),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 },
    );
  });
}
