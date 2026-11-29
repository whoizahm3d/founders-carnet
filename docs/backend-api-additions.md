# Batch 1 backend additions

These additive contracts support role dashboards and account administration. All protected endpoints use the existing bearer-token authentication.

## Dashboard reads

- `GET /api/v1/mentors/me/requests?limit=20&offset=0` is mentor-only. It returns `incoming_requests` and `active_mentees`, with contact email only after mutual acceptance.
- `GET /api/v1/investors/me/founders?limit=20&offset=0` is investor-only. It returns `founders` and `inbound_requests`, limited to verified startups with a readiness record. Readiness scores are not returned.
- `GET /api/v1/talent/me/matches?limit=20&offset=0` is talent-only. It returns the caller's matches and open roles; contact email appears only after mutual acceptance.
- `GET /api/v1/matching/me?limit=20&offset=0` keeps its existing response for founder, talent, mentor, and investor accounts. Admin receives `403`.

Pagination uses `limit` from 1 to 100 and nonnegative `offset`. Empty results retain the same object/list shape.

## Accounts

- `PATCH /api/v1/users/me` accepts `{ "full_name": "..." }` and returns the existing public user fields.
- `POST /api/v1/users/me/password` accepts `{ "current_password": "...", "new_password": "..." }` and returns `204`. A successful change increments the user's token version, invalidating previously issued tokens.

## Admin appeals

- `GET /api/v1/admin/appeals?status=pending&limit=20&offset=0` lists appeals for admins. Status is `pending`, `approved`, or `rejected`.
- `POST /api/v1/admin/appeals/{appeal_id}/decision` accepts `{ "decision": "approved"|"rejected", "notes": "..." }`. Decisions are final and recorded in the verification decision history.

## Demo seed

After applying migrations, set `DEMO_SEED_PASSWORD` (12 or more characters) in the environment and run `python ../scripts/seed_demo.py` from `backend/`. The idempotent seed writes fictional `@example.com` founder, talent, mentor, investor and admin accounts, plus city-matched ecosystem profiles and embeddings. It never prints the shared password. Use this only with a disposable demo database; use `scripts/create_admin.py` for a separate non-demo administrator.


## Public contact form

- `POST /api/v1/contact` is unauthenticated and accepts `{ "name": "...", "email": "...", "message": "..." }`. Name is limited to 120 characters, email to 254, and message to 5000. It returns `201 { "id": 123, "status": "received" }`.
- The endpoint allows five submissions per hour per IP. It commits the message before attempting optional notification. Delivery failure is logged with only the exception type and does not change the success response.
- Set `ADMIN_CONTACT_EMAIL` to enable email delivery. SMTP host and sender are required when enabled; username and password must be set together. Notification uses STARTTLS by default.
- Contact messages are retained for 90 days and purged daily by the Celery Beat schedule.

## Guides

- `GET /api/v1/guides` requires authentication and returns the shared guide plus a matching role guide. The body is Markdown content stored under `backend/guides/`; stable IDs follow `{role}-getting-started`. Empty role-specific content still returns the shared guide with the same response shape.

## Batch 2 authentication and verification

These routes use the existing auth limiter. Error response bodies use FastAPI's existing `{"detail":"..."}` shape. OAuth login is public and accepts only `founder`, `talent`, `mentor`, or `investor` as the `{role}` path value.

### Password reset

- `POST /api/v1/auth/forgot-password` is public and accepts `{ "email": "user@example.com" }`. With reset email configured it always returns `202 { "message": "If an account exists, reset instructions will be sent." }`, including when no active account exists or delivery fails. Missing SMTP or `PASSWORD_RESET_URL` configuration returns `503` before account lookup. Invalid email returns `422`; rate limit returns `429`.
- `POST /api/v1/auth/reset-password` is public and accepts `{ "token": "<one-time-token>", "new_password": "..." }`. Password length is 8 to 128 characters. Success returns `204` with no body and invalidates prior sessions by incrementing `token_version`. Unknown, expired, and used tokens share `400 { "detail": "Reset token is invalid or expired." }`; invalid fields return `422`; rate limit returns `429`.
- Only the SHA-256 token hash is stored. The link is emailed through the configured SMTP server and expires after 30 minutes.

### OAuth login

- `GET /api/v1/auth/{provider}/state` is public. `{provider}` is `google`, `github`, or `linkedin`. It returns `200 { "state": "<opaque-value>", "expires_at": "<ISO-8601 UTC>" }`; the state expires after 10 minutes and can be consumed once for that provider. Unsupported providers return `422`, missing provider configuration returns `503`, and rate limits return `429`.
- `POST /api/v1/auth/{provider}/{role}` accepts `{ "authorization_code": "...", "consent_accepted": true }` and requires `X-OAuth-State: <state>` from the preceding state response. `{provider}` is `google`, `github`, or `linkedin`; `{role}` is one of the four public roles. A new account returns `201`; an existing linked identity or safe same-role verified-email link returns `200`. The body is `{ "access_token": "...", "token_type": "bearer", "user": { "id": 1, "email": "...", "full_name": "...", "role": "..." } }`.
- OAuth errors: `400` for unaccepted consent or invalid/expired/replayed/provider-mismatched state; `401` for a rejected code or unverified/incomplete provider identity; `409` for a conflicting identity, disabled account, admin account, role mismatch, or a Google third-party email that is not authoritative for linking; `422` for an invalid provider, role, or body; `429` for rate limits; `503` for missing provider configuration or temporary provider failure. Google email linking requires a verified Gmail address or verified Workspace `hd` claim. Provider response bodies and tokens are never returned or persisted.

### SECP reviewer path and GitHub activity cut

- `POST /api/v1/verification/me`, `GET /api/v1/verification/me`, and the admin queue/decision contracts keep their existing request and response shapes. For mentor and investor submissions, the current manual SECP checker places the case in `pending_review` regardless of aggregate score. The admin-only queue carries the submitted SECP entity name and registration number in the SECP signal snapshot; an admin records the final outcome through the existing decision route.
- GitHub activity metadata (public repository count, commit recency, and language mix) is not collected or used by the re-ranker in this batch. The optional GitHub URL and existing URL-presence signal remain unchanged. See the dated decision and pending report row for FR-13.

## Clean-checkout configuration for Batch 2

Apply migrations with `python -m alembic upgrade head` from `backend/`. Backend settings load `backend/.env` for a local API process. Docker Compose project settings remain in the private repository-root `.env`; container environment variables take precedence. Configure `PASSWORD_RESET_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM_EMAIL`, and optionally the paired `SMTP_USERNAME` and `SMTP_PASSWORD`, `SMTP_STARTTLS`, and `SMTP_TIMEOUT_SECONDS` to enable password reset email. Configure each provider with its matching `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`; `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, `GITHUB_OAUTH_REDIRECT_URI`; or `LINKEDIN_OAUTH_CLIENT_ID`, `LINKEDIN_OAUTH_CLIENT_SECRET`, `LINKEDIN_OAUTH_REDIRECT_URI`. No live provider call is needed for pytest.
