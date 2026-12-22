import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AGADIR, inAgadir, kmBetween, nearestArea } from './places.ts';

const areas = [
  { name: 'Hay Mohammadi', lat: 30.4065, lng: -9.5585 },
  { name: 'Talborjt', lat: 30.4266, lng: -9.6053 },
];

describe('places', () => {
  it('measures kilometres', () => {
    assert.equal(kmBetween(AGADIR, AGADIR), 0);
    const km = kmBetween(areas[0], areas[1]);
    assert.ok(km > 4 && km < 6, `${km}`);
  });
  it('knows what is in Agadir', () => {
    assert.ok(inAgadir(areas[0]));
    assert.ok(!inAgadir({ lat: 33.57, lng: -7.59 })); // Casablanca
  });
  it('finds the nearest hay', () => {
    assert.equal(nearestArea(areas, { lat: 30.425, lng: -9.6 })?.name, 'Talborjt');
    assert.equal(nearestArea([], AGADIR), null);
  });
});
