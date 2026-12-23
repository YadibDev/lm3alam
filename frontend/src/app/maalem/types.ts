// JSON shapes of the server (backend/app/maalem_part/views.py). Keep the names in sync.
import { JobStatus, MediaItem } from '../base/types';

export interface MaalemMe {
  first_name: string;
  photo_url: string | null;
  is_available: boolean;
  is_busy: boolean;
  available_until: string | null;
}

/** "Gains". */
export interface Earnings {
  week: number;
  rating: number | null;
  ratings_count: number;
  cancellations: number;
  jobs: {
    id: number;
    trade_id: string;
    problem: { name: string; name_ar: string };
    visit_only: boolean;
    customer: string;
    closed_at: string;
    stars: number | null;
    amount: number;
  }[];
  next: number | null;
}

export type OfferState = 'pending' | 'accepted' | 'rejected' | 'withdrawn' | 'cancelled';
/** Null shows waiting and active accepted offers; done contains the archived offers. */
export type Filter = 'pending' | 'accepted' | 'rejected' | 'done' | null;

export interface OfferTerms {
  kind: 'fixed' | 'visit';
  amount: number;
  parts_included: boolean;
  eta_minutes: number;
}

export interface MyOffer extends OfferTerms {
  id: number;
  job_id: number;
  state: OfferState;
  /** The customer refused this offer; else they chose somebody else, or the job ended. */
  refused: boolean;
  created_at: string;
}

export interface NearbyJob {
  id: number;
  status: JobStatus;
  is_open: boolean;
  problem: { id: string; name: string; name_ar: string };
  description: string;
  area_name: string;
  area_name_ar: string;
  distance_km: number | null;
  customer_price: number | null;
  photos: number;
  voices: number;
  sent_at: string;
  my_offer: MyOffer | null;
}

export interface JobDetail extends NearbyJob {
  media: MediaItem[];
  /** Only for the chosen maalem, once the customer confirmed it. */
  amount_paid: number | null;
  /** Only for the chosen maalem. */
  contact: {
    name: string;
    phone: string | null;
    address_note: string;
    lat: number;
    lng: number;
  } | null;
  /** Only for the chosen maalem. */
  work: {
    arrives_at: string | null;
    visit_price: number | null;
    agreed_price: number | null;
    parts_included: boolean | null;
    pending_price: FinalPrice | null;
    result: 'repaired' | 'visit_only' | null;
  } | null;
}

/** The price of the whole work, that the customer accepts or refuses. */
export interface FinalPrice {
  amount: number;
  parts_included: boolean;
  reason: string;
}

export interface Application extends MyOffer {
  job: NearbyJob;
}

export interface ApplicationsPage {
  offers: Application[];
  counts: Record<OfferState, number>;
  next: number | null;
}
