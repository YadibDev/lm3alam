// JSON shapes of the server (backend/app/user_part/views.py). Keep the names in sync.

export interface Problem {
  id: string;
  name: string;
  name_ar: string;
  usual_price_low: number | null;
  usual_price_high: number | null;
  needs_description: boolean;
}

export interface Trade {
  id: string;
  name: string;
  name_ar: string;
  is_open: boolean;
  available_count: number;
  problems: Problem[];
}

/** A town that names a place (GET /places). */
export interface City {
  name: string;
  name_ar: string;
  lat: number;
  lng: number;
}

/** GET /places: the towns, and the outline of where maalem works (Morocco), as [lat, lng] corners. */
export interface PlacesResponse {
  cities: City[];
  outline: [number, number][];
}

export interface Rules {
  price_min: number;
  price_max: number;
  price_changes_max: number;
  max_photos: number;
  job_open_minutes: number;
}

export interface TradesResponse {
  trades: Trade[];
  rules: Rules;
}

export interface MediaItem {
  id: number;
  kind: 'photo' | 'voice';
  url: string;
}

export type JobStatus =
  | 'open'
  | 'assigned'
  | 'arrived'
  | 'working'
  | 'finished'
  | 'closed'
  | 'cancelled'
  | 'expired';

export interface JobMaalem {
  id: number;
  name: string;
  photo_url: string | null;
  phone: string | null;
  rating: number | null;
  ratings_count: number;
  jobs_done: number;
  lat: number | null;
  lng: number | null;
}

export interface PendingPrice {
  id: number;
  amount: number;
  parts_included: boolean;
  reason: string;
}

export interface Job {
  id: number;
  status: JobStatus;
  trade: { id: string; name: string; name_ar: string };
  problem: { id: string; name: string; name_ar: string };
  description: string;
  area_name: string;
  area_name_ar: string;
  lat: number;
  lng: number;
  address_note: string;
  media: MediaItem[];
  customer_price: number | null;
  price_changes_left: number;
  maalems_told: number;
  offers_count: number;
  created_at: string;
  sent_at: string;
  expires_at: string;
  accepted_at: string | null;
  arrives_at: string | null;
  finished_at: string | null;
  closed_at: string | null;
  visit_price: number | null;
  agreed_price: number | null;
  /** With the parts or not, for the accepted price (null while open or for a visit only). */
  parts_included: boolean | null;
  amount_paid: number | null;
  result: 'repaired' | 'visit_only' | null;
  maalem: JobMaalem | null;
  pending_price: PendingPrice | null;
  usual_price: { low: number; high: number } | null;
  no_offer_help: boolean;
  is_late: boolean;
  late_minutes: number;
  can_cancel: boolean;
  cancel_needs_reason: boolean;
  notice: { kind: 'sent_again' | 'maalem_cancelled'; maalem_name: string } | null;
  cancelled_by_maalem: boolean;
  my_rating: { stars: number; comment: string } | null;
  can_rate: boolean;
  server_time: string;
}

export interface Review {
  stars: number;
  comment: string;
  author_name: string;
  created_at: string;
}

export interface MaalemCard {
  id: number;
  name: string;
  photo_url: string | null;
  area_name: string;
  area_name_ar: string;
  rating: number | null;
  ratings_count: number;
  jobs_done: number;
  reviews: Review[];
}

export interface Offer {
  id: number;
  kind: 'fixed' | 'visit';
  amount: number;
  parts_included: boolean;
  eta_minutes: number;
  note: string;
  maalem: MaalemCard;
}

export interface JobListItem {
  id: number;
  status: JobStatus;
  trade: { id: string; name: string; name_ar: string };
  problem: { id: string; name: string; name_ar: string };
  area_name: string;
  area_name_ar: string;
  customer_price: number | null;
  agreed_price: number | null;
  visit_price: number | null;
  amount_paid: number | null;
  offers_count: number;
  has_pending_price: boolean;
  maalem_name: string | null;
  created_at: string;
  expires_at: string;
  arrives_at: string | null;
}

export interface NewJobBody {
  trade_id: string;
  problem_type_id: string;
  description: string;
  media_ids: number[];
  area_name: string;
  lat: number;
  lng: number;
  address_note: string;
  customer_price: number | null;
}
