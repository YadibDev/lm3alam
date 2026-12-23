# The maalem side: jobs near you

What a maalem sees at `/maalem`: the open jobs near them, their offers ("Mes offres") and
notifications. Backend: `backend/app/maalem_part/`. Website: `frontend/src/app/maalem/`.

## Rules (all checked by the server)

- A maalem sees a job when it is open, of one of their trades, within the radius (`dispatch_radius_km`),
  not their own, and they are approved, "Disponible" and without an active job.
- One offer per job. Sending again is possible only after withdrawing it, or when the chosen maalem
  cancelled and the job opened again. A refused offer is final.
- An offer waits (`sent`) until **the customer of the job** accepts or refuses it. Then it cannot change.
- The name, phone and address of the customer are sent only to the chosen maalem, until the job closes
  ("Gains" keeps the first name).
- "Disponible" ends at 21:00, Morocco time.

| `offers.status` | "Mes offres" |
|---|---|
| `sent` | En attente |
| `accepted` on an unfinished job | Acceptée |
| `refused` (this offer), `not_chosen` (another one, or the job ended) | Refusée |
| `accepted` on a finished/closed job, `withdrawn`, `cancelled` | Terminée (in "Terminées") |

"Toutes" shows only waiting and accepted offers whose jobs are still active. Rejected and finished/history
offers are available in their own filters.

## Requests (`/api/v1`, also in `/docs` of the server)

| Request | |
|---|---|
| `GET /maalem/me`, `PATCH /maalem/availability` | the maalem; the switch `{is_available}` |
| `GET /maalem/jobs`, `GET /maalem/jobs/{id}` | jobs near them; one with its photos |
| `GET /maalem/jobs/{id}/media/{media_id}` | a photo or the voice message |
| `POST /maalem/jobs/{id}/offers` | `{kind, amount, parts_included, eta_minutes}`; 409 `already_applied`, `job_closed`, `maalem_busy`, `not_available` |
| `GET /maalem/offers?state=pending\|accepted\|rejected\|done&before=&limit=` | "Mes offres"; without `state`, returns waiting and active accepted offers |
| `GET`, `PATCH /maalem/offers/{id}`, `POST /maalem/offers/{id}/withdraw` | one offer; change or withdraw it while it waits |
| `POST /maalem/jobs/{id}/arrived`, `/start`, `/finish`, `/cancel` | the steps of the chosen maalem (see below); each answers the job |
| `POST /maalem/jobs/{id}/price` `{amount, parts_included, reason}`, `DELETE …/price` | the final price, which the customer accepts or refuses; take it back while it waits |
| `GET /maalem/earnings?before=&limit=` | "Gains": received in the last 7 days, rating, own cancellations in 30 days, closed jobs |
| `POST /offers/{id}/refuse` | the customer refuses (accept and the list of offers are in the user part) |
| `GET /notifications?before=&limit=`, `GET /notifications/unread-count` | of the person signed in |
| `POST /notifications/{id}/read`, `POST /notifications/read-all` `{up_to}` | |

## The work, after the offer is accepted

`backend/app/maalem_part/work.py`, buttons in `frontend/src/app/maalem/job-work.ts`:
`assigned` → arrived → final price (for a visit, or when the price changes) → start → finish → the customer confirms
the amount and rates → "Gains". The customer may also say "arrived" and "finished" (`user_part/deal.py`), when
the maalem forgets. The maalem can cancel until the work starts: the job then opens again.
409 `price_needed` (no accepted price yet), `price_waiting` (the customer has not answered), `job_gone`; 422 `bad_price`.
Sending the same step twice changes nothing.

## Database

Migration `maalem_part_0001`: `offers.created_at`, the status `refused`, the table `notifications`.

## Notifications and live updates

For customers and maalems. Everything starts from a new row in `job_events`: call `add_event`, nothing else.

1. `maalem_part/notifications.py` writes the notifications in the same transaction and announces the job.
2. PostgreSQL sends it (`NOTIFY maalem_live`) when the transaction commits; `app/live.py` passes it to the open
   pages of the people concerned: `GET /api/v1/live` (server-sent events), only "job 12 changed".
3. `frontend/src/app/notifications/live.ts` calls `jobChanged`; pages listen with `onJobChanged`
   (`base/job-changes.ts`) and load the job again. The server sends a `beat` every 5 seconds: after 12 seconds of
   silence the page knows the connection is lost. Without the connection they ask every few seconds.
4. `notifications/notices.ts` fills the bell, and shows a notification of the phone or computer when the page is
   open but not visible and the person allowed it (`public/sw.js`). A closed website receives nothing: that needs
   Web Push (keys and a table of devices).

## Login

`current_maalem` stands on `current_user` (`user_part/auth.py`), which reads the session. A signed-in user becomes a
maalem at `/maalem` (`POST /maalem/register` `{trades, lat, lng}`). They see the phone and address of customers who
choose them, so they wait as `pending` until the team approves them; with `APP_ENV=dev` they are approved at once.
There is no approval page yet: `UPDATE maalems SET status = 'approved' WHERE user_id = ...`.
Test maalems come from `scripts/seed_dev.py`. To act as one in
development: `python scripts/test_session.py Said` in `backend/` prints the `lm3alam_session` cookie.
