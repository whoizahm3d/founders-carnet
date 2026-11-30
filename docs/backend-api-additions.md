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

After applying migrations, set `DEMO_SEED_PASSWORD` (12 or more characters) and run `python ../scripts/seed_demo.py` from `backend/`. The idempotent seed only writes fictional `@example.com` accounts. It never prints the password and does not provision the administrator.


## Public contact form

- `POST /api/v1/contact` is unauthenticated and accepts `{ "name": "...", "email": "...", "message": "..." }`. Name is limited to 120 characters, email to 254, and message to 5000. It returns `201 { "id": 123, "status": "received" }`.
- The endpoint allows five submissions per hour per IP. It commits the message before attempting optional notification. Delivery failure is logged with only the exception type and does not change the success response.
- Set `ADMIN_CONTACT_EMAIL` to enable email delivery. SMTP host and sender are required when enabled; username and password must be set together. Notification uses STARTTLS by default.
- Contact messages are retained for 90 days and purged daily by the Celery Beat schedule.

## Guides

- `GET /api/v1/guides` requires authentication and returns the shared guide plus a matching role guide. The body is Markdown content stored under `backend/guides/`; stable IDs follow `{role}-getting-started`. Empty role-specific content still returns the shared guide with the same response shape.
