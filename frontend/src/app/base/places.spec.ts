import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { inMorocco, kmBetween, MOROCCO_VIEW, nearestCity } from './places.ts';

const cities = [
  { name: 'Agadir', name_ar: 'أكادير', lat: 30.4278, lng: -9.5981 },
  { name: 'Inezgane', name_ar: 'إنزكان', lat: 30.3553, lng: -9.5381 },
  { name: 'Casablanca', name_ar: 'الدار البيضاء', lat: 33.5731, lng: -7.5898 },
];

// A square around Agadir, as GET /places gives an outline: [lat, lng] corners.
const square: [number, number][] = [
  [31, -10],
  [31, -9],
  [30, -9],
  [30, -10],
];

describe('places', () => {
  it('measures kilometres', () => {
    assert.equal(kmBetween(cities[0], cities[0]), 0);
    const km = kmBetween(cities[0], cities[1]);
    assert.ok(km > 9 && km < 11, `${km}`);
  });
  it('knows what is inside the outline', () => {
    assert.ok(inMorocco({ lat: 30.41, lng: -9.56 }, square));
    assert.ok(!inMorocco({ lat: 33.57, lng: -7.59 }, square)); // Casablanca is outside this square
    assert.ok(!inMorocco({ lat: 30.5, lng: -10.5 }, square));
    assert.ok(!inMorocco({ lat: 30.5, lng: -9.5 }, []));
  });
  it('names a place by the nearest town', () => {
    assert.equal(nearestCity(cities, { lat: 30.41, lng: -9.564 })?.name, 'Agadir');
    assert.equal(nearestCity(cities, { lat: 30.36, lng: -9.54 })?.name, 'Inezgane');
    assert.equal(nearestCity(cities, { lat: 33.6, lng: -7.6 })?.name, 'Casablanca');
    assert.equal(nearestCity([], MOROCCO_VIEW), null);
  });
});
