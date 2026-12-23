# maalem: build the user part

You are helping me build one part of a team project. I am **person 3**. My part is everything the normal user does: choose a maalem, send a job, compare the offers, follow the work, accept the final price, pay and rate.

Read this whole file first. Then do **step 0 only** and wait for my answer.

## 1. The project in short

- maalem is a website for all of Morocco (until 22 December 2026: Agadir only). It works like inDrive, but for repairs. The user shows a problem and says a price. Maalems nearby (plumber, electrician, carpenter, later mechanic) accept it or send another price, and the user chooses one.
- A maalem can also offer a **visit price**, for example 50 DH. He looks at the problem first, then he sends the final price.
- No work starts before the user accepts the price in the app. Payment is in cash. Both sides rate each other.
- Phone first. The same pages must also work on a computer.
- Page texts are in French, Arabic comes later. Code, comments and commits are in English.

**Stack:** React + Vite + TypeScript in `web/`, FastAPI + SQLAlchemy + Alembic in `server/`, PostgreSQL with PostGIS. If the repo already uses something else, follow the repo and tell me.

## 2. Who builds what

| Person | Part | Routes | Tables |
|---|---|---|---|
| 1 | Login, account, public profile of a maalem | `/login`, `/account`, `/maalems/:id` | `users`, `login_codes` |
| 2 | Everything the maalem does | `/maalem/...` | `maalems`, `maalem_trades`, `offers`, `price_changes` |
| **3 (me)** | **Everything the user does** | `/`, `/new/:trade`, `/jobs/:id`, `/jobs/:id/offers` | `trades`, `problem_types`, `jobs`, `job_media`, `ratings` |
| 4 | Bouch3ayb, the chat assistant (hidden for now, 22 December 2026) | `/bouch3ayb` | his own |

`job_events` is the history of every job and belongs to everybody. Write one row in it for each action.

Build only my part. When I need something from another person and it is not there yet, use a stand-in (section 9). Never change another person's files or tables without asking me.

## 3. How to work with me

- Use short, simple English. After each step, tell me what you made, how I can try it, what you tested and what is not done.
- One step at a time. Start each step with a plan of 10 lines or less and wait for my OK. Stop at the end of the step.
- Ask me when a choice changes what the user sees, or what another person uses. Choose the small technical things yourself and tell me in one line.
- Put my code in its own folders, so four people don't edit the same files: `web/src/user/`, `server/app/user_part/`, `server/tests/user_part/`. Shared pieces (colours, header, buttons, price tape, API client, job draft) go in `web/src/base/`.
- No passwords or keys in the code or in git. Use `.env` and keep a `.env.example`.
- At the end of each step, write in `docs/user-part-progress.md` what is done and what comes next, so a new session can continue from there.
- Work on the branch `user-part`. Commit after each step. Don't push and don't merge unless I ask.

## 4. The design

The folder `design/` is the truth for the look. Each page has a picture (`.png`) and a plain page (`.html`) with the exact sizes, colours and French texts.

- `design/mobile/` is 390 px wide, `design/desktop/` is 1440 px wide.
- `design/problems/` shows no offer, offer taken and maalem late. They come from an older phone app: keep the content, but use our web header.
- `design/icons/` has the 4 trades and Bouch3ayb. All other icons are from `lucide-react`.
- `design/people/` has portraits for test data.
- `design/tokens.css` has the colours and sizes. Start from it.

Open the picture and the HTML of a page before you build it. Rebuild it with React components, don't paste the HTML. Names, prices and numbers in the design are examples: they must come from the server.

Rules of the look:

- **Colours:** blue is for everything the user can press. Yellow is only for prices and for the maalem side. Red is for cancel and problems. No shadows, no gradients.
- **Fonts:** Readex Pro for words, Barlow Condensed 700 for all numbers (prices, minutes, km). Use the `@fontsource` packages.
- **Sizes:** corners 12 px, main buttons 56 px high, nothing to press smaller than 44 px, 20 px of space on the left and right of a phone.
- **Two layouts:** phone layout below 1024 px, computer layout from 1024 px. On the computer, two phone steps often sit side by side.
- **The price tape** is our main idea, so build it well. It is a yellow measuring tape under a pointer that stays in the middle, and the tape moves. A short mark every 10 DH, a long mark and a number every 50 DH, 1.6 px per DH on a phone and 1.9 on a computer. A blue bar on the lower edge shows the usual price. The − and + buttons change the price by 10 DH. A real `<input type="range">` lies over the drawing, so a finger, a mouse and the keyboard all work.

Keep all texts in `web/src/texts/fr.ts`, and use CSS like `margin-inline-start` instead of `margin-left`, so Arabic is easy to add later.

## 5. My pages

In the header, “Mes travaux” leads to the newest active job, or to `/account` when there is none.

### Home, `/`
Design: `home`

- Show the trades from the server with the number of maalems available now. A closed trade has a dashed border and “Bientôt disponible”, and cannot be pressed.
- If the user has an active job, show the blue bar from `sent-offers-arrived` at the top. It leads to that job, and its words fit the status.
- Links to other parts: Se connecter, Vous êtes maalem ?. (“Demandez à Bouch3ayb” is hidden for now.)

### New job, `/new/:trade`
Design: `new-job-problem` and `new-job-price` on a phone (two steps), `new-job` on a computer (one page)

- **Problem:** the list for this trade comes from the server. For “Autre problème”, show a text field “Décrivez le problème” (required, 300 characters). This field is not in the design, so keep it simple.
- **Photos:** up to 3. Before sending, make them smaller in the browser (longest side 1600 px, JPEG).
- **Voice message:** one, up to 60 seconds. The user can record, listen and delete. Accept webm and mp4, because browsers record different types.
- **Place:** a map with a pin. Start from the phone's position if the user allows it. If not, the user places the house on a big map of all of Morocco (“Choisir sur la carte”): a touch puts the house there and, while the map is far, comes closer (the town, then the street); the keyboard works too. “Changer” opens the same map. There is no list of hays any more (changed on 22 December 2026). The place is named by the nearest town of a list (`CITIES` in `backend/app/user_part/geo.py`). Use Leaflet with OpenStreetMap (keep its credit line) in one component, so we can change the map later. Add one optional field “Rue, immeuble, étage” (`address_note`). It is not in the design, and the maalem sees it only after he is chosen.
- **Price:** the tape starts in the middle of the usual price, or at 100 DH when there is no usual price. “Je ne connais pas le prix” sends no price (design: `new-job-price-unknown`).
- **Button:** “Envoyer à 12 plombiers”, with the real number and the right trade. With 0 maalems, write “Envoyer ma demande”.
- **No account before this button.** If the user is signed out, keep the draft, go to `/login?next=...`, and send the job after the login without asking anything again. The photos and the voice message wait in the browser: upload them after the login, just before you send the job.

### Job sent, `/jobs/:id` while the status is `open`
Design: `sent`, `sent-offers-arrived`

- Show the price, the problem, the place and the time left. When the first offer arrives, the blue bar appears by itself.

### Offers, `/jobs/:id/offers`
Design: `offers`

- Sort by Prix, Arrivée or Note. Arrivée is first.
- Each card shows the photo, name, rating, price, minutes, and with or without the parts. A visit offer has the label “la visite”. A maalem with fewer than 3 ratings shows “Nouveau” instead of a rating.
- New offers appear without a reload. Add them at the bottom, and sort again only when the user presses a sort button, so “Accepter” never moves under a finger.
- “Modifier” changes the price (3 times at most). “Annuler ma demande” closes the job.
- On a phone, the name opens `/maalems/:id` (person 1). On a computer, the right side shows the maalem whose card is pressed.

### The job, `/jobs/:id` after an offer is accepted

One address for the whole job. The status from the server decides what it shows:

| Status | Design | What the user sees |
|---|---|---|
| `assigned` | `on-the-way` | Map, minutes left, call button, step 1 “En route” |
| `arrived` | `on-the-way` | Step 2 “Sur place”. For a visit: the maalem is looking at the problem |
| `arrived` or `working`, with a price waiting | `final-price` | The new price, with or without the parts, the reason, accept or refuse |
| `working` | `on-the-way` | Step 3 “Travail” |
| `finished` | `finish` | Amount paid, 1 to 5 stars, a comment |
| `closed` | not drawn | A short summary with the price. If the user has not rated yet, show the stars here for 3 days |
| `cancelled`, `expired` | not drawn | One sentence, and a button to send the job again |

“Partager” opens the phone's share menu, or WhatsApp if there is none, with the maalem's name, trade and arrival time.

### When something goes wrong

| Situation | What the page does |
|---|---|
| No offer after 5 minutes | Design `no-offer`: raise the price or add a photo. Write “sous le prix habituel” only when it is true |
| The offer was taken or taken back | Design `offer-taken`: say it, and show the other offers |
| The maalem is 20 minutes late | Design `maalem-late`: call him, or send the job out again |
| No maalem is available when the job is sent | Say it at once and keep the job open |
| The maalem cancels after he was chosen | Say it. The job is open again for 30 new minutes, and new offers can come |
| The job expired | One button sends it again with the same photos and price |
| The connection is lost | A small bar “Connexion perdue. On réessaie.”, then load the job again |
| The connection is lost while a job is sent | Keep the request and say “Connexion perdue. On réessaie.”. It leaves by itself when the connection is back (tries at 2, 4, 8, then every 15 s), with the same Idempotency-Key: never two jobs |

Every page also needs a loading state and an error state with a button to try again.

## 6. Data

Prices are whole dirhams (integers). Times are stored in UTC and shown in Morocco time. Use the id type that is already in the repo, or integers if there is none.

**My tables**

- `trades`: id (a short text such as `plumber`), name_fr, name_ar, is_open, position
- `problem_types`: id (such as `leak`), trade_id, name_fr, name_ar, usual_price_low, usual_price_high, position
- `jobs`: id, customer_id, maalem_id, trade_id, problem_type_id, description, area_name, point, address_note, status, customer_price, price_changes_used, maalems_told, visit_price, agreed_price, amount_paid, result, created_at, expires_at, accepted_at, arrives_at, finished_at
- `job_media`: id, owner_id, job_id, kind (`photo` or `voice`), storage_key, created_at
- `ratings`: id, job_id, from_user, to_user, stars, comment, created_at. One rating per person and job
- `job_events` (shared): id, job_id, actor_id, kind, data, created_at

**Tables of the others that I read**

- `users`: id, phone, full_name, photo_key, language (person 1)
- `maalems`: user_id, status, base_point, last_point, last_point_at, available_until (person 2)
- `maalem_trades`: maalem_id, trade_id (person 2)
- `offers`: id, job_id, maalem_id, kind (`fixed` or `visit`), amount, parts_included, eta_minutes, note, status (person 2)
- `price_changes`: id, job_id, amount, parts_included, reason, status (person 2)

**Status values.** Use exactly these words:

- `jobs.status`: open, assigned, arrived, working, finished, closed, cancelled, expired
- `jobs.result`: repaired, visit_only
- `offers.status`: sent, accepted, not_chosen, withdrawn, cancelled
- `price_changes.status`: pending, accepted, refused

My code moves a job to `assigned`, `closed`, `cancelled` and `expired`. The code of person 2 moves it to `arrived`, `working` and `finished`.
The user may also say it (23 December 2026): `arrived` (from `assigned`) and `finished` (from `arrived` or `working`, when no final price waits for an answer), with the events `arrived_by_customer` and `finished_by_customer`. The maalem's job page shows the same four steps (`base/job-steps.ts`) with a sentence for each, then the amount paid, and the bell tells the maalem (`customer_says_arrived`, `customer_says_finished`, `job_closed`): changes in person 2's files, agreed on 23 December 2026.

**Protection in the database**

```sql
CREATE UNIQUE INDEX ON jobs (customer_id)         WHERE status = 'open';
CREATE UNIQUE INDEX ON jobs (maalem_id)           WHERE status IN ('assigned', 'arrived', 'working');
CREATE UNIQUE INDEX ON offers (job_id, maalem_id) WHERE status = 'sent';
CREATE UNIQUE INDEX ON offers (job_id)            WHERE status = 'accepted';
CREATE UNIQUE INDEX ON price_changes (job_id)     WHERE status = 'pending';
-- only working since user_part_0003: a visit the user marks finished has no agreed price
ALTER TABLE jobs ADD CONSTRAINT jobs_working_needs_price CHECK (status <> 'working' OR agreed_price IS NOT NULL);
```

**First content.** Trades: plumber, electrician and carpenter are open, mechanic is closed. Leave `usual_price_low` and `usual_price_high` empty until the team has real prices. Only the leak can have 100 to 200, as a test value. When there is no usual price, hide the blue bar.

- Plombier: Fuite d’eau, Évacuation bouchée, Robinet ou toilettes, Chauffe-eau électrique, Autre problème
- Électricien: Plus de courant, Disjoncteur qui saute, Prise ou interrupteur, Lampe, Autre problème
- Menuisier: Porte, Fenêtre, Placard, Meuble cassé, Autre problème
- Mécanicien: Voiture qui ne démarre pas, Batterie, Pneu crevé, Moteur qui chauffe, Autre problème

## 7. Requests

Every path starts with `/v1`. All of them need a signed-in user, except `GET /trades`.

| Request | What it does |
|---|---|
| `GET /trades` | Trades, problems, usual prices, and how many maalems are available now |
| `POST /uploads` | Save one photo or voice message, answer with its id |
| `GET /media/{id}` | Open a photo or voice message |
| `POST /jobs` | Send a job |
| `GET /jobs?state=active` or `past` | The jobs of this user. Person 1 uses `past` on the account page |
| `GET /jobs/{id}` | Everything about one job |
| `PATCH /jobs/{id}` | Change the user's price or add a photo while the job is open |
| `POST /jobs/{id}/again` | Send an expired or cancelled job again, with the same photos and price |
| `GET /jobs/{id}/offers` | The offers with status `sent` |
| `GET /maalems/{id}` | The public profile of an approved maalem, with the last 20 reviews. Never the phone (person 1) |
| `POST /offers/{id}/accept` | Accept an offer. Send the amount on the screen: `{"amount": 50}` |
| `POST /price-changes/{id}/accept` and `/refuse` | Answer a new price, also with the amount on the screen |
| `POST /jobs/{id}/arrived` | The user says the maalem is there (`assigned` → `arrived`) |
| `POST /jobs/{id}/finished` | The user says the work is over (`arrived` or `working` → `finished`); `409 price_waiting` while a final price waits |
| `POST /jobs/{id}/confirm` | Confirm the end and the amount paid |
| `POST /jobs/{id}/cancel` | Cancel with a reason, or send the job out again when the maalem is late |
| `POST /jobs/{id}/rating` | Give stars and a comment |

To send a job:

```json
{
  "trade_id": "plumber", "problem_type_id": "leak", "description": "", "media_ids": [31],
  "lat": 30.42, "lng": -9.59, "address_note": "", "customer_price": 150
}
```

The server names the place (`area_name`) by the nearest town of its list; an `area_name` in the body is not used.

A job and an offer look like this. Keep these names, because the others use them too.

```json
{
  "id": 12, "status": "arrived",
  "trade": {"id": "plumber", "name": "Plombier"},
  "problem": {"id": "leak", "name": "Fuite d’eau"},
  "description": "", "area_name": "Agadir", "lat": 30.42, "lng": -9.59,
  "media": [{"id": 31, "kind": "photo", "url": "/v1/media/31"}],
  "customer_price": 150, "price_changes_left": 3, "maalems_told": 12, "offers_count": 0,
  "expires_at": "2026-12-22T14:30:00Z", "arrives_at": "2026-12-22T14:20:00Z",
  "visit_price": 50, "agreed_price": null, "amount_paid": null, "result": null,
  "maalem": {"id": 2, "name": "Said", "photo_url": null, "phone": "+212600000000", "rating": 4.8, "ratings_count": 41},
  "pending_price": {"id": 7, "amount": 250, "parts_included": true, "reason": "Le tuyau sous l’évier est cassé."}
}
```

```json
{
  "id": 88, "kind": "visit", "amount": 50, "parts_included": false, "eta_minutes": 15, "note": "",
  "maalem": {"id": 2, "name": "Said", "photo_url": null, "area_name": "Agadir", "rating": 4.8, "ratings_count": 41, "jobs_done": 57}
}
```

When a rule says no, answer with status 409 and a short code: `{"error": "offer_gone"}`. The website shows its own French sentence for each code:

| Code | Sentence |
|---|---|
| `job_already_open` | Vous avez déjà une demande ouverte. |
| `trade_closed` | Ce métier n’est pas encore ouvert. |
| `outside_area` | Pour le moment, nous travaillons seulement au Maroc. |
| `offer_gone` | Cette offre n’est plus disponible. Choisissez-en une autre. |
| `price_changed` | Le prix a changé. Regardez le nouveau prix avant d’accepter. |
| `job_gone` | Votre demande n’est plus ouverte. |
| `price_limit` | Vous avez déjà changé votre prix 3 fois. |
| `too_late` | Vous ne pouvez plus annuler ce travail. |

## 8. Rules the server must check

Never trust the website for these. Keep the numbers in the settings, because we will change them after the first tests.

**Privacy**

1. A user can only see and change their own jobs. For somebody else's job, answer 404.
2. The maalem's phone number appears only after the user accepts his offer. It is never in the list of offers.
3. Remove the hidden data of every photo on the server too (GPS position, phone model). Before he is chosen, a maalem must not find the address in a photo.
4. Photos and voice messages are not in a public folder. Only the user of the job and the maalems who can see this job can open them.

**Sending**

5. One open job per user. It stays open 30 minutes, then it becomes `expired`. A small task on the server checks this every minute, and every request also checks `expires_at`.
6. The user's price is empty, or from 20 to 1,000 DH. The place is in Morocco, the Sahara included (`MOROCCO_OUTLINE` in `geo.py`; until 22 December 2026: within 20 km of Agadir).
7. The job goes to the 20 nearest approved maalems within 10 km who do this trade, are switched on and have no active job. `maalems_told` is that number.
8. The user can change the price 3 times while the job is open.

**Accepting**

9. **The user never accepts a price they did not see.** The website sends the amount it shows. If the offer or the final price has changed, answer `price_changed`.
10. Two users can press “Accepter” for the same maalem at the same moment. The first one wins and the second gets `offer_gone`. Do it in one transaction:

```sql
BEGIN;
SELECT pg_advisory_xact_lock(1);               -- one acceptance at a time

UPDATE offers SET status = 'accepted'
 WHERE id = :offer_id AND status = 'sent' AND amount = :seen_amount
RETURNING job_id, maalem_id, kind, amount, eta_minutes;   -- no row: price_changed or offer_gone

UPDATE jobs
   SET status = 'assigned', maalem_id = :maalem_id,
       agreed_price = CASE WHEN :kind = 'fixed' THEN :amount END,
       visit_price  = CASE WHEN :kind = 'visit' THEN :amount END,
       accepted_at = now(), arrives_at = now() + make_interval(mins => :eta_minutes)
 WHERE id = :job_id AND customer_id = :me
   AND status = 'open' AND expires_at > now();  -- no row: roll back

UPDATE offers
   SET status = CASE WHEN job_id = :job_id THEN 'not_chosen' ELSE 'withdrawn' END
 WHERE status = 'sent' AND (job_id = :job_id OR maalem_id = :maalem_id);
COMMIT;
```

**The final price**

11. Accepting a price sets `agreed_price`. It replaces the visit price, so the user never pays both.
12. Refusing the final price of a **visit** closes the job: status `closed`, result `visit_only`, amount paid = the visit price. The user can still rate.
13. Refusing a later change keeps the old price, and the work continues. The button then says “Refuser et garder 180 DH”.

**Cancelling and ending**

14. Before an offer is accepted, the user can cancel freely. After that, only with a reason and only until the work starts. After the maalem has arrived for a visit, the user cannot cancel, only refuse the final price.
15. When the maalem is 20 minutes late, the user can send the job out again with the same photos and price. It is open for 30 new minutes, the old offer becomes `cancelled`, and this maalem cannot answer again.
16. `confirm` works only when the job is `finished`. If the amount paid is higher than the agreed price, save the event `paid_more`. If the user never confirms, the job closes by itself after 24 hours.
17. Ratings: 1 to 5 stars and a comment, once, within 3 days after the job closes.
18. The same press twice gives the same answer and changes nothing the second time.

## 9. Stand-ins until the others are ready

Give each stand-in a clear name and list them in `docs/stand-ins.md`, so we can delete them later.

- **Login (person 1).** (Done: the real login is in place, see `docs/stand-ins.md`.) All my requests use one function, `current_user`. If it does not exist, make one that reads a header `X-Dev-User`. It works only when `APP_ENV=dev`, and the server must refuse to start with it anywhere else.
- **Maalems (person 2).** If the tables are missing, create them exactly as in section 6 and tell me. Write a script `server/scripts/fake_maalem.py` that plays the maalem:
  - `offers 12` sends three offers to job 12: Youssef 180 DH fixed with the parts in 10 min, Said 50 DH visit in 15 min, Hassan 150 DH fixed without the parts in 25 min
  - `arrive 12`, `price 12 250`, `start 12`, `finish 12`
- **Live updates (person 2).** Ask the server again every 3 seconds while the page is visible. Put this behind one function, `onJobChanged(jobId)`, so a WebSocket can replace it. A live message will only say that a job changed, and the page then loads that job again.
- **Pages of the others.** Show a simple page “Bientôt”.

## 10. What the others need from me

- **Person 1:** the login page goes back to `next` when it is done, and shows a short summary of the job draft.
- **Person 2:** the names in sections 6 and 7. Before he is chosen, a maalem gets the town (`area_name`) and a rounded distance, never the exact point. An offer with the status `cancelled` means that this maalem cannot offer on the same job again.
- **Person 4:** Bouch3ayb fills in the same job draft as my form. Then the user checks it on my page and sends it.

```ts
// web/src/base/jobDraft.ts
export type JobDraft = {
  tradeId: string | null
  problemTypeId: string | null
  description: string
  photos: File[]          // stay in the browser until the job is sent
  voice: File | null
  place: { areaName: string; lat: number; lng: number; note: string } | null
  customerPrice: number | null   // null means “Je ne connais pas le prix”
}
```

## 11. Steps

**Step 0. Look and plan.** Look at the pictures in `design/mobile` and `design/desktop`, and at what is already in the repo. Then tell me what exists, what is missing, your questions (5 at most) and your plan for step 1. Write no code yet.

**Step 1. The base and the home page.** The web project if there is none, colours, fonts, header for phone and computer, buttons, price tape, API client, texts, “Bientôt” page, home page. If there is no server yet, ask me first, because person 1 may be making it. Write a short `CLAUDE.md` if there is none: the commands, the folders, who owns what, and “for the user part, read `docs/user-part.md`”.
*Done when* the home page looks like both pictures, and the tape works with a finger, the mouse and the keyboard.

**Step 2. Send a job.** My tables, trades, uploads, new job, draft, job sent, cancel, expiry.
*Done when* I choose Plombier, pick a problem, add a photo, record my voice, set 170 DH and send. After a reload I see the same job with the right price and time left. A second open job is refused with a clear French sentence.

**Step 3. Offers and accept.** The fake maalem script, offers, sorting, changing the price, accepting, the “on the way” page. This is the first goal of the whole team.
*Done when* `fake_maalem.py offers 12` shows three offers on my page within a few seconds, without a reload, I accept Said, and I see him on the way. Two users who accept the same maalem at the same moment get one winner.

**Step 4. Do the job.** Arrival, final price, work, finish, amount paid, stars.
*Done when* three paths work with the script: accept 250 DH, refuse and pay the visit, and a fixed price without a final price.

**Step 5. When something goes wrong.** Every line of the table in section 5, and rules 14 to 18.
*Done when* I can see each case with the script or with a short setting for tests.

**Step 6. Join the parts.** Replace the stand-ins one by one, when I tell you that a part is ready.
*Done when* one browser is the user, another one is the maalem, and a whole job works from the login to the stars.

## 12. Before you say a step is done

- Run the server tests against a real PostgreSQL. There is a test for each rule in section 8 that this step touches, also for the bad cases.
- From step 3 on, one Playwright test plays the whole path on a phone screen.
- Take a screenshot of each page at 390 × 844 and at 1440 × 900, open it next to the design picture, and fix the differences. Check 360 px too: no sideways scroll.
- Check that every field has a label and that the keyboard reaches every button.
- Tell me honestly what you did not test.

To try it on a real phone, the phone's position and the voice message need HTTPS. Show me an easy way to do it when we reach step 2.

Now start with step 0.
