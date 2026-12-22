# Stand-ins of the user part

Things that are fake until the other parts are ready. Each one is marked `STAND-IN` in the code
(`grep -rn STAND-IN backend frontend/src frontend/e2e`). Delete or replace them in step 6.

## Login — person 1

| Where | What it does now | To do when the real login is ready |
|---|---|---|
| `backend/app/user_part/auth.py` | `current_user` reads the header `X-Dev-User` (a user id). `LOGIN_IS_STANDIN = True`: the server **refuses to start** unless `APP_ENV=dev`. | Make `current_user` read the real session, set `LOGIN_IS_STANDIN = False`. |
| `backend/app/user_part/routes.py` (end) | `GET /api/v1/dev/users` and `GET /api/v1/dev/me` (404 unless `APP_ENV=dev`). | Delete. |
| `frontend/src/app/base/login-page.ts`, route `/login` | Lists the test customers; "Continuer comme Fatima Zahra". Goes back to `next` and shows the job draft summary. | Replace with person 1's page; keep `next` and the draft summary (`JobDrafts` in `base/jobDraft.ts`). |
| `frontend/src/app/base/api.ts`, `base/session.ts` | The chosen test user is kept in `localStorage` (`maalem.devUser`) and sent as `X-Dev-User`. | `Session.load`, `signInAs`, `signOut` call the real login. |
| `frontend/public/people/`, `photo_url()` in `backend/app/user_part/others.py` | Test portraits served by the website. | Person 1 decides how photos of people are served. |
| `setLanguage()` in `frontend/src/app/texts/texts.ts` | The chosen language (French or Arabic) is kept only in the browser (`localStorage`, `maalem.lang`). | Also save it in `users.language` and use it after the login. |

## Tables of the others — persons 1 and 2

`backend/alembic/versions/standin_0001_users_maalems.py` (`users`, `maalems`) and
`standin_0002_offers.py` (`maalem_trades`, `offers`, `price_changes`) create the tables exactly as in
section 6 of `docs/user-part.md`. The chain is `standin_0001 → user_part_0001 → standin_0002 → user_part_0002`
(`user_part_0002` writes the Arabic names of the problems). When persons 1 and 2 have their migrations, remove the
two stand-ins, point `user_part_0001` at person 1's last migration and `user_part_0002` at person 2's.

## The maalem side — person 2

| Where | What it does now |
|---|---|
| `backend/scripts/fake_maalem.py` | Plays the maalem straight in the database: `offers`, `arrive`, `price`, `start`, `finish`, `take`, `reprice`, `late`, `cancel`, `age`, `expire`, `show` (`--help`). |
| `frontend/e2e/user-part/fake.sh` | The same script on the browser-test database. |
| `frontend/src/app/base/job-changes.ts` | `onJobChanged(jobId, changed)` asks the server every 3 seconds while the page is visible. A live message (WebSocket) of person 2 replaces it: it only says "job N changed", the page then loads the job again. |

## Test data

`backend/scripts/seed_dev.py` adds 4 customers (Fatima Zahra, Omar, Nadia, Karima), maalems with
trades, places, past jobs and ratings (the "12 disponibles", Said's two reviews of the design).
Only for development and the tests; never in production.

## Pages of the others ("Bientôt")

`frontend/src/app/base/soon-page.ts` shows a short "Bientôt" page for:

| Route | Owner |
|---|---|
| `/account` | person 1 |
| `/maalems/:id` (maalem profile, opened from an offer on a phone) | person 1 |
| `/maalem`, `/maalem/**` ("Passer en mode maalem", "Devenir maalem") | person 2 |

`/ar` and `/fr` are not "Bientôt" pages any more: they choose the language and open the home page.

**Bouch3ayb (person 4) is hidden for now:** no link on any page and no `/bouch3ayb` page. To bring it back,
revert the commit "User part website: hide Bouch3ayb for now" (`git log --grep Bouch3ayb`).

## Data the team must still give

- **Usual prices:** only "Fuite d'eau" has 100 to 200 DH, as a test value (`user_part_0001_tables.py`). The others are empty, so no "usual price" is shown for them.
- **Towns and the outline of Morocco** (`backend/app/user_part/geo.py`): 88 towns with approximate centres (`CITIES`)
  name the places, and a hand-drawn outline (`MOROCCO_OUTLINE`, a little wide on purpose) says what is in Morocco.
  Both should be checked with real data before the launch. There are no hays any more.
- **"Carte d'identité vérifiée"** box of the computer offers page: no data for it yet, so it is not shown.
