# Google Authentication Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add Google OIDC sign-in with PostgreSQL-backed revocable sessions to the existing Angular and FastAPI application.

**Architecture:** The browser uses Google authorization code flow through FastAPI. FastAPI verifies Google identity, stores users and opaque sessions in PostgreSQL, and issues an HttpOnly session cookie. Angular consumes `/api/auth/*` and guards an account route.

**Tech Stack:** Angular 22, FastAPI, SQLAlchemy 2.x, Alembic, PostgreSQL 17, Authlib, pytest, Httpx, Angular TestBed.

**Spec:** `docs/superpowers/specs/2026-12-22-google-auth-design.md`

## Global Constraints

- Keep FastAPI, SQLAlchemy 2.x, Psycopg 3, PostgreSQL 17, Angular, Nginx, and Docker Compose.
- Use Alembic migrations; do not use `create_all()` for the auth schema.
- Store all credentials only in environment variables.
- Keep PostgreSQL and FastAPI off host-published ports.
- Do not add roles or permission checks in this version.
- Preserve `GET /api/health`.
- Use `lm3alam_session` as the only browser session cookie.

## Review Focus

- OAuth state replay or mismatch must fail before a session is created; owned by Task 2 and covered by callback rejection tests.
- Unverified Google email or missing subject must be rejected; owned by Task 3 and covered by callback identity tests.
- Expired or revoked sessions must become unauthenticated; owned by Task 4 and covered by current-user tests.
- Missing or mismatched CSRF tokens must not revoke or mutate sessions; owned by Task 4 and covered by logout tests.
- A duplicate Google subject from concurrent callbacks must yield one user; owned by Task 3 and covered by a repeated-subject test.

---

### Task 1: Add Auth Dependencies and Database Migration

**Files:**
- Modify: `backend/requirements.txt`
- Modify: `.env.example`
- Modify: `compose.yaml`
- Create: `alembic.ini`
- Create: `backend/alembic/env.py`
- Create: `backend/alembic/script.py.mako`
- Create: `backend/alembic/versions/<revision>_create_auth_tables.py`
- Create: `backend/alembic/README`
- Test: `backend/tests/test_auth_models.py`
- Test: `backend/tests/test_migrations.py`

**Interfaces:**
- Consumes: `Base` from `app.database`, `DATABASE_URL` from the environment.
- Produces: SQLAlchemy `User` and `Session` types and Alembic revisions that create `users` and `sessions`.

- [ ] **Step 1: Add failing model and migration tests**

Create tests that expect `User.google_subject` unique, `User.email` unique, `Session.user_id` foreign key to `users.id`, and `Session.revoked_at` nullable.

- [ ] **Step 2: Run the targeted tests and verify they fail**

Run: `cd backend && pytest tests/test_auth_models.py tests/test_migrations.py -v`

Expected: the auth models or migration module are not yet importable.

- [ ] **Step 3: Add Authlib and test dependencies**

Add `authlib`, `itsdangerous`, `pytest`, and `httpx` to `backend/requirements.txt` with compatible bounded versions. Add Google, auth-session, and redirect variables to `.env.example` and `compose.yaml` using names from the design.

- [ ] **Step 4: Initialize Alembic and create the auth migration**

Configure Alembic to import `app.database.Base` and create `users` plus `sessions`. `users.id` is UUID; `google_subject`, lower-cased `email`, and display name are non-null except as specified; `sessions.id`, `csrf_token`, `expires_at`, `created_at`, `revoked_at`, and `user_id` match the design. Add indexes for `sessions.user_id`, `sessions.expires_at`, and `sessions.revoked_at`.

- [ ] **Step 5: Implement SQLAlchemy auth models**

Create `backend/app/models/user.py` and `backend/app/models/session.py` using typed SQLAlchemy 2.x declarations and relationships.

- [ ] **Step 6: Run migration and model tests**

Run: `cd backend && pytest tests/test_auth_models.py tests/test_migrations.py -v`

Expected: PASS.

- [ ] **Step 7: Commit the auth schema foundation**

Run: `git add backend/requirements.txt .env.example compose.yaml alembic.ini backend/alembic backend/app/models backend/tests/test_auth_models.py backend/tests/test_migrations.py && git diff --cached --check && git commit -m "add auth database foundation"`

### Task 2: Add Google OIDC Configuration and OAuth State Handling

**Files:**
- Create: `backend/app/auth/settings.py`
- Create: `backend/app/auth/google.py`
- Create: `backend/tests/test_google_auth.py`
- Modify: `backend/app/main.py`

**Interfaces:**
- Consumes: Google environment variables and a FastAPI application.
- Produces: `GoogleAuthSettings`, `build_google_login_redirect()`, and `validate_google_callback(state, nonce, code)`.

- [ ] **Step 1: Add failing configuration and callback-state tests**

Test missing Google environment variables raise a startup configuration error, login state and nonce are signed short-lived cookies, callback state mismatch raises an OAuth error, and callback nonce mismatch raises an OAuth error.

- [ ] **Step 2: Run tests and verify they fail**

Run: `cd backend && pytest tests/test_google_auth.py -v`

Expected: FAIL with missing auth modules.

- [ ] **Step 3: Implement settings and Google OIDC client**

Create `GoogleAuthSettings` with exact environment names from the design. Configure Authlib discovery against Google's issuer and require issuer and nonce verification during ID-token parsing.

- [ ] **Step 4: Register login and callback routes**

Add `GET /api/auth/google/login` and `GET /api/auth/google/callback` to `backend/app/main.py`. Login creates the OAuth state and nonce; callback validates state before exchanging the authorization code.

- [ ] **Step 5: Run tests**

Run: `cd backend && pytest tests/test_google_auth.py -v`

Expected: PASS.

- [ ] **Step 6: Commit OAuth flow foundation**

Run: `git add backend/app/auth backend/app/main.py backend/tests/test_google_auth.py && git diff --cached --check && git commit -m "add Google OAuth flow"`

### Task 3: Create and Link Authenticated Users

**Files:**
- Create: `backend/app/auth/users.py`
- Modify: `backend/app/auth/google.py`
- Modify: `backend/app/main.py`
- Create: `backend/tests/test_auth_users.py`

**Interfaces:**
- Consumes: verified Google claims containing `sub`, `email`, `email_verified`, `name`, and `picture`.
- Produces: `find_or_create_google_user(db, claims) -> User`.

- [ ] **Step 1: Add failing identity and account tests**

Test missing `sub`, unverified email, missing email, and lowercase-email normalization. Test repeated subjects create or update one user, and concurrent repeated subjects cannot create duplicate rows.

- [ ] **Step 2: Run tests and verify they fail**

Run: `cd backend && pytest tests/test_auth_users.py -v`

Expected: FAIL with missing user-account logic.

- [ ] **Step 3: Implement identity validation and account upsert**

Require `sub`, `email`, and `email_verified=true`. Normalize email for storage and lookup. Insert on first subject; update name and avatar on later subjects.

- [ ] **Step 4: Connect callback to user upsert**

After verified ID-token claims pass, call `find_or_create_google_user` before creating a session.

- [ ] **Step 5: Run tests**

Run: `cd backend && pytest tests/test_auth_users.py -v`

Expected: PASS.

- [ ] **Step 6: Commit user account behavior**

Run: `git add backend/app/auth backend/app/main.py backend/tests/test_auth_users.py && git diff --cached --check && git commit -m "add Google user accounts"`

### Task 4: Add Server Sessions, Current User, CSRF, and Logout

**Files:**
- Create: `backend/app/auth/sessions.py`
- Create: `backend/app/auth/dependencies.py`
- Modify: `backend/app/main.py`
- Create: `backend/tests/test_auth_sessions.py`

**Interfaces:**
- Consumes: `Request`, `Response`, `Session` database row, and `get_db`.
- Produces: `create_session(db, user) -> Session`, `cleanup_sessions(db, now) -> None`, `get_session(request, db) -> Session | None`, `get_current_user(...) -> User`, and `require_csrf(request, session) -> None`.

- [ ] **Step 1: Add failing session endpoint tests**

Test callback sets `lm3alam_session` with HttpOnly, Secure, SameSite=Lax, and seven-day expiry. Test `/api/auth/me` is unauthenticated without a cookie, authenticated with a live cookie, and unauthenticated after expiry or revocation. Test logout sets `revoked_at` and expires the cookie. Test `/api/auth/csrf` returns 401 without a live session. Test missing and mismatched CSRF reject logout. Test session creation deletes expired and revoked sessions.

- [ ] **Step 2: Run tests and verify they fail**

Run: `cd backend && pytest tests/test_auth_sessions.py -v`

Expected: FAIL with missing session dependencies.

- [ ] **Step 3: Implement opaque session creation and lookup**

Generate at least 32 bytes of cryptographically random URL-safe session data. Store a SHA-256 digest of that value as `Session.id`, never the raw cookie value, and store the user and CSRF token alongside it. Look up only by the digest of the request cookie. Reject expired and revoked rows.

Implement `cleanup_sessions(db, now) -> None` to delete rows where `expires_at <= now` or `revoked_at is not null`. Call it before creating each new session; this requires no background worker and limits growth under normal authentication activity.

- [ ] **Step 4: Implement auth endpoints and dependency**

Add `GET /api/auth/me`, `GET /api/auth/csrf`, and `POST /api/auth/logout`. `/api/auth/me` returns `{ "authenticated": false }` anonymously or `{ "authenticated": true, "user": {...} }` for a live session. Protected routes use `get_current_user` to return 401 when no live session exists.

- [ ] **Step 5: Run tests**

Run: `cd backend && pytest tests/test_auth_sessions.py -v`

Expected: PASS.

- [ ] **Step 6: Commit server-session behavior**

Run: `git add backend/app/auth backend/app/main.py backend/tests/test_auth_sessions.py && git diff --cached --check && git commit -m "add server-side auth sessions"`

### Task 5: Add Angular Auth State and Account Routes

**Files:**
- Create: `frontend/src/app/auth/auth.service.ts`
- Create: `frontend/src/app/auth/auth.guard.ts`
- Create: `frontend/src/app/auth/auth.interceptor.ts`
- Create: `frontend/src/app/pages/login/login.ts`
- Create: `frontend/src/app/pages/login/login.html`
- Create: `frontend/src/app/pages/account/account.ts`
- Create: `frontend/src/app/pages/account/account.html`
- Modify: `frontend/src/app/app.routes.ts`
- Modify: `frontend/src/app/app.config.ts`
- Test: `frontend/src/app/auth/auth.spec.ts`
- Test: `frontend/src/app/auth/auth.guard.spec.ts`

**Interfaces:**
- Consumes: `/api/auth/me`, `/api/auth/csrf`, and `/api/auth/logout`.
- Produces: `AuthService.currentUser`, `AuthService.loadSession()`, `AuthService.logout()`, `authGuard`, and `authInterceptor`.

- [ ] **Step 1: Add failing Angular auth tests**

Test initial session loading, logout after CSRF retrieval, guard allowing a resolved authenticated user, guard redirecting an anonymous account visit to `/login`, and interceptor adding `X-CSRF-Token` to state-changing requests only.

- [ ] **Step 2: Run tests and verify they fail**

Run: `cd frontend && npm test -- --watch=false`

Expected: FAIL with missing auth files or route behavior.

- [ ] **Step 3: Implement AuthService and interceptor**

Use Angular HttpClient and RxJS. `loadSession()` calls `/api/auth/me`; `logout()` fetches `/api/auth/csrf` first and then posts `/api/auth/logout` with `X-CSRF-Token`. State-changing methods are POST, PUT, PATCH, and DELETE.

- [ ] **Step 4: Implement guard and routes**

Add `/login` and `/account`; protect `/account` with `authGuard`. Add the auth routes to `app.config.ts` using `provideHttpClient(withInterceptors([...]))` as supported by Angular 22.

- [ ] **Step 5: Run frontend tests**

Run: `cd frontend && npm test -- --watch=false`

Expected: PASS.

- [ ] **Step 6: Commit Angular auth state**

Run: `git add frontend/src/app && git diff --cached --check && git commit -m "add Angular auth state"`

### Task 6: Replace the Placeholder UI and Add Login and Account Views

**Files:**
- Modify: `frontend/src/app/app.ts`
- Modify: `frontend/src/app/app.html`
- Modify: `frontend/src/app/app.css`
- Modify: `frontend/src/app/pages/login/login.html`
- Modify: `frontend/src/app/pages/account/account.html`
- Test: `frontend/src/app/app.spec.ts`

**Interfaces:**
- Consumes: `AuthService.currentUser` and the auth routes.
- Produces: a top-level account-aware shell and functional login/logout views.

- [ ] **Step 1: Add failing UI tests**

Test the login page navigates to `/api/auth/google/login` for sign-in, the account page renders name/email and logout action, and the shell exposes Sign in or Account based on auth state.

- [ ] **Step 2: Run tests and verify they fail**

Run: `cd frontend && npm test -- --watch=false`

Expected: FAIL with placeholder UI or missing account content.

- [ ] **Step 3: Implement the account-aware shell and auth pages**

Replace the Angular starter template and placeholder styles. Add a sign-in link on `/login` and a logout button on `/account`; do not write Google credentials or tokens into frontend source.

- [ ] **Step 4: Build and test frontend**

Run: `cd frontend && npm run build && npm test -- --watch=false`

Expected: Angular build succeeds and UI tests pass.

- [ ] **Step 5: Commit the auth UI**

Run: `git add frontend/src/app && git diff --cached --check && git commit -m "add Google auth UI"`

### Task 7: Add End-to-End Security and Deployment Validation

**Files:**
- Create: `backend/tests/test_auth_integration.py`
- Modify: `.env.example`
- Modify: `README.md`
- Modify: `PROJECT_CONTEXT.md`
- Modify: `nginx/default.conf`
- Modify: `nginx/production.conf`

**Interfaces:**
- Consumes: the completed auth API and frontend routes.
- Produces: verified local and production behavior plus setup documentation.

- [ ] **Step 1: Add failing integration tests**

Test complete callback success sets a session and user, callback with invalid state redirects to `/login?error=oauth`, callback with unverified email redirects to `/login?error=identity`, and expired/revoked sessions return unauthenticated or unauthorized.

- [ ] **Step 2: Run tests and verify failure before final fixes**

Run: `cd backend && pytest tests/test_auth_integration.py -v`

Expected: failures identify remaining integration gaps.

- [ ] **Step 3: Complete proxy and environment validation**

Confirm `/api/auth/*` reaches FastAPI in local and production Nginx and that no auth secret is published as a frontend `environment` value. Document Google OAuth redirect URI values for localhost HTTPS and production.

- [ ] **Step 4: Run full backend and frontend validation**

Run: `cd backend && pytest -v`

Run: `cd frontend && npm run build && npm test -- --watch=false`

Run: `docker compose up --build -d && curl --insecure https://localhost:8443/api/health`

Expected: backend tests pass, frontend build/tests pass, and health remains connected.

- [ ] **Step 5: Commit integration and docs**

Run: `git add backend/tests/test_auth_integration.py .env.example README.md PROJECT_CONTEXT.md nginx/default.conf nginx/production.conf && git diff --cached --check && git commit -m "document and validate Google auth"`
