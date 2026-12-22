import type { Offer } from '../../base/types';

export type SortKey = 'price' | 'eta' | 'rating';

/** The order of the list: by price, by arrival (the default), or by note. */
export function sortOffers(offers: Offer[], key: SortKey): Offer[] {
  const byRating = (a: Offer, b: Offer) =>
    (b.maalem.rating ?? -1) - (a.maalem.rating ?? -1) ||
    b.maalem.ratings_count - a.maalem.ratings_count;
  const compare: Record<SortKey, (a: Offer, b: Offer) => number> = {
    price: (a, b) => a.amount - b.amount || a.eta_minutes - b.eta_minutes,
    eta: (a, b) => a.eta_minutes - b.eta_minutes || a.amount - b.amount,
    rating: (a, b) => byRating(a, b) || a.eta_minutes - b.eta_minutes,
  };
  return [...offers].sort(compare[key]);
}

/**
 * Keeps the order the user sees: known offers stay where they are, offers that left go away,
 * new offers come at the bottom. The list is sorted again only when the user presses a sort button.
 */
export function keepOrder(order: number[], offers: Offer[], key: SortKey): number[] {
  if (!order.length) return sortOffers(offers, key).map((offer) => offer.id);
  const ids = new Set(offers.map((offer) => offer.id));
  const kept = order.filter((id) => ids.has(id));
  const known = new Set(kept);
  return [...kept, ...offers.filter((offer) => !known.has(offer.id)).map((offer) => offer.id)];
}
