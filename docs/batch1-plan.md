# Batch 1 backend plan

## Goal and boundaries

Add the missing backend contracts needed by the role dashboards, admin appeal screen, public contact form, guides, and repeatable demo data. Keep all current route shapes stable. Work stays in `backend/`, `docs/`, and `scripts/`; no frontend, ML, RAG, package, or provider changes are planned.

Requirements: FR-7, FR-8, FR-10, FR-13, FR-18, FR-21, FR-22, FR-23, FR-24, FR-25, FR-26, FR-27; NFR-4, NFR-5, NFR-6, NFR-8, NFR-9, NFR-10, NFR-11, NFR-16, NFR-22, NFR-23.

## Current code checked

- `GET /api/v1/matching/me` already exists and returns `MatchRead[]`; Batch 1 should audit its founder, talent, mentor, and investor results and patch only missing own-record cases. Preserve its existing response shape.
- Profile appeals already have storage and a reviewer decision flow under `/api/v1/admin/verification`. Batch 1 adds the requested `/api/v1/admin/appeals` paths without changing the existing routes.
- `User.token_version` and `UserRead` already support profile updates and password-change token invalidation.
- Job applications currently allow `submitted`, `reviewing`, `shortlisted`, `rejected`, and `withdrawn`. The requested demo requires an `accepted` application, so this plan adds that allowed state through a migration.
- The accepted application status is added in migration `0018`; contact messages are added in `0019`.
- The investor policy filters out startups that are not verified or do not have a readiness assessment. Munshi Books and Chenab Pay retain an earlier approved verification plus a pending re-review request, so they stay visible to investors and can keep their jobs open. Indus Logistics is also verified and ready, with a pending request to Sana.

## Delivery slices

### Slice 1A: Role-specific match reads

1. `GET /api/v1/mentors/me/requests?limit=20&offset=0` — Bearer token, mentor role. Returns `{ "incoming_requests": MentorMatchItem[], "active_mentees": MentorMatchItem[] }`. Each item has `match_id`, `startup_id`, `startup_name`, `founder_user_id`, `founder_name`, `profile_similarity`, `request_status`, `mutual_acceptance`, and `contact_email`. Incoming rows are pending requests made by the founder; active mentees are mutually accepted rows. `contact_email` is null until both sides accept.
2. `GET /api/v1/investors/me/founders?limit=20&offset=0` — Bearer token, investor role. Returns `{ "founders": InvestorFounderMatch[], "inbound_requests": InvestorFounderMatch[] }`. Each item has `match_id`, `founder_user_id`, `founder_name`, `startup_id`, `startup_name`, `sector`, `stage`, `location`, `profile_similarity`, `request_status`, `mutual_acceptance`, and `contact_email`. Include only verified startups with at least one readiness assessment; never return readiness scores. The inbound list contains pending requests initiated by the founder. Contact stays null before mutual acceptance.
3. `GET /api/v1/talent/me/matches?limit=20&offset=0` — Bearer token, talent role. Returns `{ "matches": TalentMatch[] }`. Each item has `match_id`, `startup_id`, `startup_name`, `sector`, `stage`, `location`, `profile_similarity`, `request_status`, `mutual_acceptance`, and `open_roles: { job_id, title, employment_type, location, is_remote }[]`. Only open roles are included. No founder email or phone is returned before mutual acceptance.
4. `GET /api/v1/matching/me?limit=20&offset=0` — Keep the existing `MatchRead[]` response. Ensure it lists the caller's own records for founder, talent, mentor, and investor roles, and never includes another party's contact email before mutual acceptance. Admin remains forbidden.

Errors for these protected reads: `401` missing/invalid token, `403` wrong role, `422` invalid pagination. Empty lists return `200` with the same response shape.

### Slice 1B: Admin appeals and account maintenance

5. `GET /api/v1/admin/appeals?status=pending&limit=20&offset=0` — Admin only. `status` accepts `pending`, `approved`, or `rejected`; default is `pending`. Returns a list of `{ appeal_id, verification_id, user_id, user_role, reason, added_evidence, status, decision_reason, created_at, reviewed_by, reviewed_at }`. No contact fields.
6. `POST /api/v1/admin/appeals/{appeal_id}/decision` — Admin only. Request: `{ "decision": "approved"|"rejected", "notes": "..." }`, with nonblank notes capped at 1000 characters. Returns the updated appeal item from the list contract. The decision updates the appeal, parent verification status, and append-only `VerificationDecision` in one transaction. A final appeal cannot be changed again.
7. `PATCH /api/v1/users/me` — Any authenticated account, including admin. Request: `{ "full_name": "..." }`, trimmed and nonblank, maximum 255 characters. Returns existing `UserRead`: `{ id, email, full_name, role }`.
8. `POST /api/v1/users/me/password` — Any authenticated account. Request: `{ "current_password": "...", "new_password": "..." }`; new password is 8 to 128 characters. Returns `204 No Content`. Verify the current password, hash the new one with the existing password helper, and increment `token_version` so every old token, including the caller's, stops working.

Errors: protected routes use `401` for missing/invalid credentials, `403` for wrong role, `404` for an unknown appeal, `409` for a final appeal, `400` for an incorrect current password, and `422` for invalid request fields. Password values must not appear in logs or error bodies.

### Slice 1C: Contact, guides, and demo seed

9. `POST /api/v1/contact` — Public and rate limited. JSON request: `{ "name": "...", "email": "...", "message": "..." }`; proposed limits are name 1–120, email max 254, message 1–5000 characters. Returns `201 { "id": 123, "status": "received" }`. Returns `422` for invalid fields and `429` when rate limited. Store the message before attempting notification. If SMTP notification fails, keep the stored message, return the same success shape, and log only sanitized delivery metadata.
10. `GET /api/v1/guides` — Authenticated for founder, talent, mentor, investor, and admin. Proposed response: `{ "guides": [{ "id": "...", "title": "...", "role": "all|founder|talent|mentor|investor|admin", "body": "..." }] }`. Return stable guide IDs and the same shape for empty results. Guides are stored as static Markdown files under `backend/guides/`.
11. `scripts/seed_demo.py` — No HTTP route. Requires `DEMO_SEED_PASSWORD`; refuses to run if it is absent or shorter than 12 characters. Idempotently creates or updates only the fictional public demo accounts and their related rows. Does not create the admin; use the existing `scripts/create_admin.py` for Maryam Siddiqui. Seed values: seven founders and startups; Hamza Rauf; Asad Khan; Sana Rauf; a 3.1/5 Bilal readiness result with seven dimensions and next actions; similarity records Sara/Asad 0.94 and Bilal/Sana 0.92; pending requests Munshi Books/Asad and Indus Logistics/Sana; a mutually accepted Hamza/Mehran Works introduction; Lead Backend Engineer at Munshi Books, Core banking backend at Chenab Pay, and a backend role at Mehran Works; Hamza's applications accepted at Mehran Works and reviewing at Chenab Pay; pending startup re-review requests for Munshi Books and Chenab Pay; one pending appeal; and two dated verification decisions. Use synthetic `@example.com` emails. `Startup.stage` describes product maturity (`mvp`); financing stage belongs in descriptive text. The seed password is never printed or stored in source.

## Data and configuration changes

- Add `contact_messages` with `id`, `name`, `email`, `message`, and `created_at`; no account foreign key because the form is public. Add only indexes needed by the approved retention/purge path.
- Extend the job application status constraint and response/request schemas to allow `accepted`, retaining all existing statuses.
- Add migration `0018` after the current application-status branch, then migration `0019` for the contact table. Support SQLite migration tests as well as PostgreSQL.
- No new dependencies. Standard-library `smtplib`/`email.message` only.
- Add `.env.example` names: `DEMO_SEED_PASSWORD`, `ADMIN_CONTACT_EMAIL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM_EMAIL`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_STARTTLS`, `SMTP_TIMEOUT_SECONDS`. No real values. Notification is disabled unless an admin address is configured; SMTP must be fully configured when it is enabled.

## Files likely touched

- `backend/app/routes/intelligence.py`, `backend/app/feature_schemas.py` for match reads.
- New `backend/app/routes/admin_appeals.py`, `backend/app/routes/contact.py`, and `backend/app/routes/guides.py`; register them in `backend/app/main.py`.
- `backend/app/main.py` and `backend/app/schemas.py` for account profile/password routes, unless route ownership review favors a small `users.py` module.
- `backend/app/feature_models.py`, `backend/app/models.py`, `backend/app/config.py`, `backend/app/rate_limiter.py`, and two new Alembic migrations.
- `backend/app/tasks.py` only if the approved contact retention period is implemented in the existing purge schedule.
- `scripts/seed_demo.py`; tests in `backend/tests/`; update `backend/TESTS.md` and `backend/openapi.json` via `scripts/export_openapi.py`.
- New `docs/backend-api-additions.md` with final contracts; update `backend/README.md` with clean-checkout, migration, seed, and admin setup steps; update `.env.example` with names only.

## Tests and acceptance checks

- Mentor requests: unauthenticated and wrong-role rejection; only founder-originated pending rows in `incoming_requests`; only mutually accepted rows in `active_mentees`; contact hidden until mutual acceptance; bounded pagination.
- Investor founders: investor-only; unverified or not-ready startups excluded; no readiness result fields; inbound requests require founder initiator; contact hidden before mutual acceptance.
- Talent matches: talent-only; only the caller's records; open roles only; similarity and request status returned; no premature contact fields.
- `/matching/me`: coverage for all four public roles plus admin denial; caller-owned records only; contact fields null before both accept.
- Admin appeals list/decision: admin-only; each status filter; missing appeal; pending-to-approved/rejected update; reviewer and final reason recorded; second decision returns `409`; existing `/admin/verification` behavior remains unchanged.
- Account routes: `UserRead` allowlist; full-name trimming/validation; wrong current password; password hashing; old JWT rejected after change; new credentials can log in; no password in captured errors/logs.
- Contact: no token required; schema limits and malformed email; rate limit `429`; message persists; notification disabled without admin address; SMTP success and failure paths; logs contain no submitted message or email.
- Guides: all roles can read, stable shape, correct role filtering, no unexpected data.
- Demo seed: missing env fails safely; first run creates the expected data; second run creates no duplicates; deterministic states and synthetic emails; does not alter unrelated users; no password output.
- Apply migrations from an empty database and an existing database; run focused tests, then the backend suite; export OpenAPI and compare generated paths/contracts.

## Risks and cut line

- Contact messages contain personal data and are automatically purged after the approved 90-day period.
- SMTP may fail after storage succeeds. The API should still confirm receipt; delivery failure is logged without PII, but there is no retry queue in this slice.
- The demo's Bilal/Munshi Books match is stored at 0.92 while Munshi is pending verification. FR-10 means it stays hidden from Sana until the startup is verified and has readiness. Indus/Sana is the visible investor request.
- Migration history is checked in Alembic; existing revisions are not edited or renumbered.
- Cut line: keep the current `/matching/me` response unchanged; no frontend work, new package, contact admin inbox, SMTP retry queue, or changes to existing `/admin/verification` paths.

## Decisions recorded before implementation

- 2026-11-29: Approved static Markdown guide storage and 90-day retention for public contact messages. The existing scheduled purge path is extended for that retention period.
- Plan approved by the user with `implement batch1`.
