// JSON shapes of the server (backend/app/maalem_part/views.py). Keep the names in sync.
export interface Notice {
  id: number;
  kind: string;
  is_read: boolean;
  created_at: string;
  offer_id: number | null;
  job: {
    id: number;
    problem: { name: string; name_ar: string };
    area_name: string;
    area_name_ar: string;
  } | null;
}

export interface NoticesPage {
  notifications: Notice[];
  unread: number;
  next: number | null;
}
