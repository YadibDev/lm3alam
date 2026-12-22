// Run: node --test "src/**/*.spec.ts"   (Node 22.18 or newer reads TypeScript by itself)
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { Offer } from '../../base/types.ts';
import { keepOrder, sortOffers } from './order.ts';

function offer(
  id: number,
  amount: number,
  eta: number,
  rating: number | null,
  ratings = 10,
): Offer {
  return {
    id,
    kind: 'fixed',
    amount,
    parts_included: true,
    eta_minutes: eta,
    note: '',
    maalem: { id, name: `M${id}`, rating, ratings_count: ratings } as Offer['maalem'],
  };
}

const youssef = offer(1, 180, 10, 4.9, 63);
const said = offer(2, 50, 15, 4.8, 41);
const hassan = offer(3, 150, 25, 4.6, 18);
const nadia = offer(4, 150, 5, null, 0);

describe('sortOffers', () => {
  it('sorts by arrival, then by price', () => {
    assert.deepEqual(
      sortOffers([hassan, said, youssef, nadia], 'eta').map((o) => o.id),
      [4, 1, 2, 3],
    );
  });
  it('sorts by price, the nearest first when two prices are equal', () => {
    assert.deepEqual(
      sortOffers([youssef, hassan, said, nadia], 'price').map((o) => o.id),
      [2, 4, 3, 1],
    );
  });
  it('sorts by note, maalems without a note last', () => {
    assert.deepEqual(
      sortOffers([nadia, hassan, said, youssef], 'rating').map((o) => o.id),
      [1, 2, 3, 4],
    );
  });
  it('does not change the list it gets', () => {
    const list = [hassan, said];
    sortOffers(list, 'price');
    assert.deepEqual(
      list.map((o) => o.id),
      [3, 2],
    );
  });
});

describe('keepOrder', () => {
  it('sorts the first offers', () => {
    assert.deepEqual(keepOrder([], [hassan, said, youssef], 'eta'), [1, 2, 3]);
  });
  it('puts a new offer at the bottom, even when it is the best', () => {
    assert.deepEqual(keepOrder([1, 2, 3], [hassan, said, youssef, nadia], 'eta'), [1, 2, 3, 4]);
  });
  it('removes an offer that left and keeps the others in place', () => {
    assert.deepEqual(keepOrder([1, 2, 3], [hassan, youssef], 'eta'), [1, 3]);
  });
  it('keeps the place of an offer whose price changed', () => {
    const cheaper = { ...youssef, amount: 40 };
    assert.deepEqual(keepOrder([2, 3, 1], [cheaper, said, hassan], 'price'), [2, 3, 1]);
  });
});
