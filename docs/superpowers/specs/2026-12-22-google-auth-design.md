# Google Authentication Design

## Intent

Add Google sign-in to the Angular/FastAPI/PostgreSQL application so users can authenticate through Google and make subsequent API requests in a persistent, revocable server session.

## Goals

- Support Google sign-in using OIDC authorization code flow.
- Persist application users and server-side sessions in PostgreSQL.
- Use an HttpOnly, Secure, SameSite=Lax session cookie.
- Provide login, callback, current-user, logout, and CSRF-token endpoints.
- Keep anonymous behavior unchanged unless an endpoint requires authentication.
- Start with no application roles or permissions.

## Non-goals

- Local email/password authentication.
- GitHub or other identity providers.
- Password reset, email verification, account merging, or MFA.
- Redis, external authentication providers, or separate session infrastructure.
- Role-based or permission-based authorization.

## Anti-goals

- Storing Google access tokens or refresh tokens in the browser.
- Using bearer JWTs as the primary browser session mechanism.
- Accepting unverified Google email addresses.

## Constraints

- Angular frontend, FastAPI backend, PostgreSQL, SQLAlchemy 2.x, Alembic, and Docker Compose remain the agreed stack.
- Nginx remains the only public entry point.
- Authentication secrets and Google credentials come from environment variables only.
- The implementation must preserve the existing `/api/health` behavior.
- No destructive migration may be used for existing application data.

## Approaches

1. **Managed authentication provider:** fastest to operate, but adds an external service and contradicts the current small-stack direction.
2. **Google OIDC with stateless JWT cookies:** fewer database rows, but weaker immediate revocation and more browser-token exposure.
3. **Google OIDC with PostgreSQL sessions and an HttpOnly cookie:** selected. It adds a session table and lookup, but provides server-side revocation, keeps tokens out of Angular, and fits the existing PostgreSQL and Nginx architecture.

## Chosen Design

### Login flow

1. Angular sends the browser to `GET /api/auth/google/login`.
2. FastAPI creates a short-lived OAuth state value and nonce, stores them in short-lived HttpOnly cookies, and redirects to Google's authorization endpoint.
3. Google redirects to `GET /api/auth/google/callback`.
4. FastAPI validates state and nonce, exchanges the authorization code, verifies the ID token and issuer, and requires `email_verified=true`. It clears the transient state and nonce cookies after the callback attempt; a reused authorization code is rejected by Google's code exchange.
5. FastAPI finds or creates a user by Google `sub`, updating the application name, verified email, and avatar fields. A changed email is normalized and updated only when no other user owns it; a conflict rejects sign-in without changing either account or merging them.
6. FastAPI creates a random opaque session in PostgreSQL and sets `lm3alam_session`.
7. FastAPI redirects to `/account`.

### Session model

The session cookie contains an opaque random identifier, not user or identity-provider claims.

- Cookie name: `lm3alam_session`
- Attributes: HttpOnly, Secure, SameSite=Lax, Path=/, `Max-Age=604800`
- Sessions expire after seven days.
- Logout sets `revoked_at` on the server-side session and expires the cookie.
- Session expiry or revocation makes the session invalid immediately.
- Expired and revoked sessions are removed by the backend during session creation as lazy cleanup.
- Cleanup deletes at most 100 expired or revoked rows per session creation.
- Partial indexes cover active-session expiry and revoked-session cleanup. If cleanup work or table size becomes material, move it to periodic maintenance rather than adding a worker preemptively.

Each session stores a random CSRF token. `GET /api/auth/csrf` exposes that token to the authenticated frontend; mutating authenticated requests must include `X-CSRF-Token` matching the session.

### Data model

`users` stores the Google subject and profile data:

- Stable database UUID primary key.
- Unique `google_subject`.
- Unique lower-cased email.
- Display name.
- Optional avatar URL.
- `email_verified=true` requirement at initial sign-in.
- Created and updated timestamps.

`sessions` stores server-side session state:

- SHA-256 digest of the random opaque cookie identifier as the primary key.
- Foreign key to `users`.
- CSRF token.
- Created, expires, and revoked timestamps.

OAuth state and nonce remain transient cookies; they are not database records.

### API contract

- `GET /api/auth/google/login`: starts Google sign-in and returns a redirect.
- `GET /api/auth/google/callback`: completes sign-in and redirects to `/account`.
- `GET /api/auth/me`: returns the current authenticated user or an anonymous result.
- `GET /api/auth/csrf`: returns the current session's CSRF token.
- `POST /api/auth/logout`: revokes the current session and expires the cookie.

`GET /api/auth/csrf` requires a live session and returns 401 for an anonymous visitor. It returns `{ "csrf_token": "..." }`.

`GET /api/auth/me` returns exactly `{ "authenticated": false }` when anonymous. When authenticated it returns `{ "authenticated": true, "user": { "id": "<uuid>", "email": "<normalized-email>", "name": "<display-name>", "picture": "<url-or-null>" } }`. It never returns the CSRF token or provider tokens.

`POST /api/auth/logout` returns 401 when there is no live session, and 403 when a live session has a missing or mismatched CSRF token.

`get_current_user` is a FastAPI dependency that returns the authenticated user or raises an unauthorized response for protected endpoints. No routes become protected in the initial implementation beyond the auth endpoints that need a session.

### Frontend behavior

- Replace the Angular placeholder with an account-aware shell.
- Add `/login` and `/account` routes.
- `/login` displays a Google sign-in button that navigates to the backend login endpoint.
- `/account` displays the current user and logout action.
- An Angular auth service calls `/api/auth/me` and shares one observable/session state.
- An Angular route guard prevents `/account` from rendering before authentication is resolved.
- The HTTP interceptor adds `X-CSRF-Token` to mutating requests and tolerates anonymous `/api/auth/me`.

### Configuration

Required environment variables:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REDIRECT_URI`
- `AUTH_SESSION_SECRET` for signing short-lived OAuth cookies
- `AUTH_SESSION_DAYS=7`

Google credentials must be supplied through `.env` or `.env.production`; the example environment file must contain variable names with placeholders only.

## Failure Behavior

- Missing or invalid OAuth state: redirect to `/login?error=oauth`.
- Invalid or unverified Google identity: redirect to `/login?error=identity`.
- Reused authorization code or invalid OAuth response: redirect to `/login?error=oauth`.
- A verified Google email that conflicts with another user's normalized email: redirect to `/login?error=email_conflict`; do not update either user or link accounts.
- Database failure: normal FastAPI error handling, with no session cookie.
- Invalid or expired session: `{ "authenticated": false }` from `/api/auth/me` and 401 from protected dependencies.
- Anonymous `/api/auth/csrf`: 401 with no CSRF token.
- Missing or mismatched CSRF token on logout: 403 with no session mutation.
- If the session expires between the browser's CSRF lookup and logout, a 401 clears Angular's local auth state and is treated as already logged out; the client does not retry automatically. A 403 remains a visible logout error and does not trigger a retry loop.
- Session cleanup: expired or revoked rows are deleted lazily during successful session creation.

## Left to the Implementer

- Exact SQLAlchemy mapped types consistent with SQLAlchemy 2.x.
- Whether the Google OIDC client library is initialized once or lazily, as long as discovery and issuer/nonce verification remain enforced.
- Exact UI copy and styling.
- Migration revision filename and revision identifier.
