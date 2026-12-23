# User part: progress

Spec: `docs/user-part.md`. Stand-ins: `docs/stand-ins.md`. Branch: `user-part` (not pushed).

## Where we are (22 December 2026)

| Step | State |
|---|---|
| 1. Base and home page | done |
| 2. Send a job | done |
| 3. Offers and accept | done |
| 4. Do the job (three paths) | done |
| 5. Problem table and rules 14–18 | done |
| Arabic pages (right to left) | done, texts to check by an Arabic speaker |
| Bouch3ayb links | hidden for now (asked on 22 December 2026) |
| All of Morocco, no hay list, big map | done (asked on 22 December 2026) |
| 6. Join the parts | login and account of person 1 joined (23 December 2026); person 2 still to come |

**Next:** step 6, one stand-in at a time (`docs/stand-ins.md`). Before that, the open questions below.

## What was made

- **Server** (`backend/app/user_part/`): trades and problems, photos and voice messages, jobs, offers,
  final prices, confirm and rating, cancel, send again, the end of open jobs, and one `job_events` row per action.
  Routes in section 7 of the spec, under `/api/v1`. Errors are a word: `409 {"error": "job_already_open"}`.
  Two fields were added to the job for the pages: `parts_included` (the accepted price includes the parts or not)
  and `cancelled_by_maalem`.
- **Website** (`frontend/src/app/`): `base/` (header, API client, session, price tape, map, icons, stars, page states),
  `texts/fr.ts` (every French text), `user/home`, `user/new-job` (phone: 2 steps, computer: one page; photos,
  voice message, place, price), `user/job` (one page `/jobs/:id` for every status: sent, no offer, on the way,
  late, final price, working, finish and rating, closed, cancelled, expired), `user/offers` (`/jobs/:id/offers`).
- **Arabic** (`texts/ar.ts`, same keys as `texts/fr.ts`): pages read their texts through `texts/texts.ts`, which follows
  the chosen language. The switch is on the home page ("العربية" / "Français"); `/ar` and `/fr` also choose it.
  In Arabic the page turns right to left (`<html lang="ar" dir="rtl">`), arrows turn round, and the server sends the
  Arabic names of trades, problems and towns (`name_ar`, `area_name_ar`; migration `user_part_0002`).
- **All of Morocco** (22 December 2026): a job can be anywhere in Morocco, the Sahara included (rule 6 is now the
  outline `MOROCCO_OUTLINE` in `geo.py`). There is no list of hays: the user places the house on a big map
  (from all of Morocco, each touch comes closer: the town, then the street; the keyboard works too), and the server
  names the place by the nearest of 88 towns (`CITIES`). `GET /api/v1/places` gives the towns and the outline to
  the website; `GET /trades` has no `areas` any more. A job still goes to the maalems within 10 km.
- **First page** (23 December 2026): `/` shows the page of person 4 that presents maalem (`landing/`, copied
  from their branch) to visitors; someone signed in goes straight to the home page, now at `/home`
  (`base/visitor-guard.ts`). The "Accueil" and back links of the user pages lead to `/home`.
- **The user moves the job on** (23 December 2026): the maalem has buttons for each step (`docs/maalem-part.md`), and the user may do it too: after accepting an
  offer the user presses "Youssef est arrivé", then "Le travail est terminé" (a question first), then gives the
  amount paid and the stars on the finish page (`POST /jobs/:id/arrived`, `/finished`). The maalem's page follows
  live: the same four steps, "Vous êtes chez le client.", then "Le client a payé 180 DH.", and three new
  notifications (in person 2's files, agreed on 23 December 2026).
- **Tests**: see below.

## How to try it

```bash
# 1. server (backend/.env from backend/.env.example)
cd backend && .venv/bin/alembic upgrade head && .venv/bin/python scripts/seed_dev.py
.venv/bin/uvicorn app.main:app --port 8000
# 2. website
cd frontend && npx ng serve        # http://localhost:4200
```

Send a job (Plombier, Fuite d'eau, 170 DH), sign in with Google, then play the maalem
(the home page is `http://localhost:4200/home`; in Arabic: press "العربية", or open `http://localhost:4200/ar`)
(`N` is the job number in the address `/jobs/N`):

```bash
cd backend
.venv/bin/python scripts/fake_maalem.py offers N        # 3 offers appear within 3 seconds
.venv/bin/python scripts/fake_maalem.py arrive N        # after "Accepter" on Said
.venv/bin/python scripts/fake_maalem.py price N 250     # the final price (--no-parts, --reason "...")
.venv/bin/python scripts/fake_maalem.py start N
.venv/bin/python scripts/fake_maalem.py finish N        # then confirm and rate
# problems: take N youssef · reprice N said 70 · late N 25 · cancel N · age N 6 · expire N
```

### On a real phone (position and voice need HTTPS)

- **Android with a cable, easiest:** run `npx ng serve`, plug the phone, open `chrome://inspect` on the computer,
  "Port forwarding": `4200` → `localhost:4200`. On the phone open `http://localhost:4200`: Chrome treats localhost
  as safe, so the position and the microphone work.
- **Any phone on the same Wi-Fi:** build the website (`cd frontend && npx ng build`), start everything with
  `make up` (self-signed HTTPS on port 8443), add the tables and test people
  (`make migrate`, then `docker compose exec backend python scripts/seed_dev.py`), find the computer's address
  (`hostname -I`) and open `https://<address>:8443` on the phone. Accept the certificate warning once.

## What was tested

- **Server, real PostgreSQL:** `cd backend && .venv/bin/python -m pytest tests/user_part -q` → 84 tests, a test per
  rule with the bad cases (second open job, wrong price, price changed, offer gone, two accepts at the same time,
  limits of photos/voice/price changes, cancel rules, late and send again, maalem cancels, expiry, confirm, rating window,
  same press twice, the Arabic names in jobs, lists and offers, the place in Morocco: Las Palmas, Tindouf, Tarifa and
  Paris refused, Casablanca to Dakhla named by their town, far maalems not told).
- **Small unit tests:** `cd frontend && node --test "src/app/{base,texts,user}/**/*.spec.ts"` → 23 tests (order of offers, numbers, places;
  the Arabic texts have exactly the French keys, no French word left, the Arabic plural forms, Moroccan month names).
- **Browser, Playwright, phone screen 390×844:** `cd frontend && npx playwright test -c e2e/user-part` → 37 tests:
  - the whole path: home → Plombier → Fuite d'eau → photo → voice message → 170 DH with the keyboard → login keeps
    the draft → sent → reload keeps price and time → 3 offers without reload → accept Said → final price 250 → accept →
    finish → 250 DH → 5 stars → closed;
  - two users accept the same maalem at the same time: one wins, the other sees "Said vient de prendre un autre travail.";
  - the price tape with a finger (real touch events), a mouse and the keyboard, − / + and its ends;
  - every line of the problem table: second open job, no offer after 5 minutes (with and without "sous le prix habituel"),
    offer taken, new offers at the bottom and sorting only on press, price changed before "Accepter", maalem late →
    send again, maalem cancels → open again 30 minutes, expired → send again, cancel with a reason, connection lost and back,
    a page that cannot load and a page that does not exist;
  - every page (and the place window) at 390×844 and 1440×900, in French and in Arabic: picture saved in `frontend/e2e/user-part/screens/`
    (`mobile`, `desktop`, `ar-mobile`, `ar-desktop`), no sideways scrolling at 360 px, every field has a label,
    the Tab key reaches every button and link, and in Arabic no French word left (texts, screen-reader names, tab title);
  - Arabic: the switch and `/ar` `/fr` (kept after a reload), a whole job in Arabic (the price tape stays left to
    right with the keyboard too), and a cancel reason chosen in Arabic reaches the server in French;
  - the place: a big map and no list in the window, a touch moves the house; with no position, the map of Morocco
    (each touch comes closer) and the server names the town (Casablanca); in Madrid "hors du Maroc"; with the
    keyboard: Enter places the house, − and the arrows move the map, a point outside Morocco is refused.
- **Compared with the design** (pictures side by side) for home, new job, sent, offers arrived, offers, on the way,
  final price and finish, on phone and computer. Differences left: only test data (the photo of the leak, the
  "carte d'identité" box, review dates).
- **Arabic, looked at page by page** on a phone and a computer: home, send a job, the place window, sent, change the
  price, offers with the maalem panel, on the way, cancel with a reason, final price, finish and rating, closed,
  cancelled, login and the "Bientôt" pages.
- `npx ng build` ends without warnings (first load 88 kB compressed).

## Not tested (honest list)

- Real phones (iPhone Safari, Android Chrome): only Chromium with a phone screen. Do the steps above on a real phone.
- A real microphone and big camera photos: the tests use Chromium's fake microphone and a small picture.
- The Arabic texts were not read by an Arabic speaker, and no screen reader was tried in Arabic (TalkBack, VoiceOver).
- The real login, the real maalem side and live messages: stand-ins only.
- `make up` with the production build behind Nginx: the website was tested with `ng serve`.
- The outline of Morocco and the 88 town centres were checked by eye on the OpenStreetMap map and with lists of
  places (42 border and coast places inside, 26 places of the neighbours outside), not with official data.
- The 5-minute timers with real waiting: the tests move the time in the database (`fake_maalem.py age/late/expire`).

## Choices made (small technical ones)

- The repo already had Angular 22 + FastAPI (the spec says React + Vite), so the website is Angular; folders are
  `frontend/src/app/user/`, `frontend/src/app/base/`, `backend/` (the spec says `web/src/...` and `server/`); routes are under `/api/v1`.
- Icons: a small `Icon` component with the Lucide shapes (ISC licence) instead of the whole Lucide package
  (the package made the first load 20 MB in development).
- No PostGIS (not in the repo's database image): a PostgreSQL `point` and a SQL function `km_between`. Enough for
  now; with many thousands of maalems, filter by a box around the house first, or add PostGIS.
- All of Morocco without an outside service: the outline is drawn by hand in `geo.py` (a little wide, so no border
  or coast town is left out) and a place is named by the nearest of 88 towns, so no address is sent to a
  geocoding company. The server names the place itself; the website gets the same towns and outline from
  `GET /places`, so both say the same.
- The map with no house shows all of Morocco; a touch places the house and, while the map is far, comes 4 steps
  closer (country → town → street). Double touch does not zoom (the touch already does).
- The job draft is in `frontend/src/app/base/jobDraft.ts` (`JobDraft` type, kept in the browser for the login).
- The route on the map is a straight line from the maalem to the house (no road routing).
- Offers order: first list sorted by "Arrivée"; new offers go at the bottom; the list moves only when a sort button is pressed.
- Arabic: Modern Standard Arabic with simple words; Latin digits (as on Moroccan price tags); "درهم" written in full;
  minutes in full, smaller than the number ("15 دقيقة", `base/minutes.ts`); Moroccan month names ("12 دجنبر").
  The price tape, the map and phone numbers stay left to right. Names of people keep their place in a sentence
  (invisible isolate marks); what people wrote is shown as they wrote it. French stays the first language (no
  automatic choice from the browser). The fixed cancel reasons are still sent to the server in French, so the
  data does not depend on the language of the page.

## Limits against abuse

Too many gives 429 and a clear sentence. Change them in the environment of the server (`user_part/settings.py`):
`MAALEM_JOBS_PER_HOUR` (6), `MAALEM_UPLOADS_PER_HOUR` (40), `MAALEM_UNUSED_MEDIA_HOURS` (24: photos never sent with
a job are deleted). Bouch3ayb: 20 questions a minute and 200 an hour per address (`bouch3ayb/router.py`).

## Shared files changed (please check)

`compose.yaml` and `compose.prod.yaml` (`APP_ENV`; production refuses to start with the stand-in login, `MEDIA_DIR`),
`.env.example`, `backend/.env.example`, `.gitignore`, `backend/.dockerignore`, `backend/app/main.py` (adds the router),
`backend/requirements*.txt`, Alembic setup (`backend/alembic*`), `frontend/package.json` and lock (fonts, Leaflet,
Playwright), `frontend/angular.json` (proxy for `ng serve`, Leaflet allowed), `frontend/src/index.html`,
`frontend/src/styles.css`, `frontend/src/app/app.*` (routes and the app shell; the starter page was removed).

## Open questions

1. Places are named by the nearest of 88 towns, not by hay. Is the town enough for the maalems, or do we want
   neighbourhood names later? The town centres and the outline of Morocco are approximate: check them with real data.
   The home page counts the free maalems of all of Morocco; the send button counts those within 10 km.
2. Real usual prices per problem (now only "Fuite d'eau", 100–200 DH, as a test value).
3. The values of `maalems.status` used by person 2: the user part counts a maalem as free when `status = 'approved'`, `available_until` is in the future and he has no active job.
4. Arabic: an Arabic speaker should read `frontend/src/app/texts/ar.ts`, the problem names (migration `user_part_0002`)
   and the towns (`geo.py`). Should the website choose Arabic by itself when the phone is in Arabic? Should cancel
   reasons be stored as codes instead of French sentences?
5. Where the "carte d'identité vérifiée" date of a maalem comes from (person 1 or 2?).
6. Photos and voice messages in production: they are files in `MEDIA_DIR`; a Docker volume is needed.
7. Map pictures come from tile.openstreetmap.org: fine for tests, but heavy use needs another tile service.
