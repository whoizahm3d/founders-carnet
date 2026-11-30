# backend

FastAPI gateway and services (auth, profile, startup intelligence, matching, compliance, admin), the LLM Gateway, database models and migrations, and Celery jobs.

## Local database and API

The repository-root `compose.yaml` provides a local PostgreSQL 17 server with pgvector. In the repository-root `.env`, set `CARNET_DB_PASSWORD` to a random 32-character alphanumeric value for Docker Compose. Keep it private. For a locally run API, place backend settings such as `DATABASE_URL`, `GEMINI_API_KEY`, and `RATE_LIMIT_STORAGE_URI` in `backend/.env`.

```env
CARNET_DB_PASSWORD=your-random-32-character-value
DATABASE_URL=postgresql+psycopg://founders_carnet:your-random-32-character-value@localhost:5432/founders_carnet
```

Start the database, Redis, API, worker, and the single Celery Beat scheduler from the repository root:

```powershell
docker compose up -d db redis api worker beat
Set-Location backend
.\.venv\Scripts\Activate.ps1
python -m alembic upgrade head
```

The database and Redis ports are bound to localhost only. Their data persists in the
`founders_carnet_pgdata` and `founders_carnet_redisdata` Docker volumes. The API is
available at `http://localhost:8000`. Profile embedding updates are queued for the
worker after a matching profile is saved. If Redis cannot accept the task, the API
regenerates that embedding synchronously. Beat queues the due-account purge every
15 minutes; run exactly one Beat scheduler for this schedule.

For a direct API run from `backend/`, activate the virtual environment and start
Uvicorn with the backend environment file so its values are loaded before settings
are initialized:

```powershell
Set-Location backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --env-file .env --reload --port 8000
```

If Redis is unavailable, the rate limiter selects in-memory storage at startup and
logs that choice. In-memory limits are per process. To force this mode, uncomment
`RATE_LIMIT_STORAGE_URI=memory://` in the optional `backend/.env.example` settings.
When Redis is selected, the limiter uses bounded connection timeouts and falls back
to in-memory storage if Redis later becomes unreachable.

To export the current gateway contract after route changes:

```powershell
Set-Location ..
.\backend\.venv\Scripts\python.exe scripts\export_openapi.py
```

The generated schema is saved at `backend/openapi.json`.

The API loads `backend/.env` automatically, including when launched from another working directory. From `backend/`, start it with `uvicorn app.main:app --reload --port 8000`. The compliance endpoint is `POST /api/v1/compliance/questions` and requires a founder token. Set `GEMINI_API_KEY` in `backend/.env`. Gemini defaults to the validated `gemini-3.1-flash-lite` model for readiness, pitch, feedback and resume generation. Set `GEMINI_MODELS` only when intentionally overriding that model list. Requests time out after `30000` ms by default; readiness and pitch use the same 30 second cap. `GEMINI_REQUEST_TIMEOUT_MS` accepts values from `10000` to `120000`. `RATE_LIMIT_STORAGE_URI=memory://` selects per-process memory rate limiting for local development without Redis. If Redis is configured but unavailable at API startup, the limiter switches to memory storage and logs the choice. The FastAPI lifespan loads the matching sentence-transformer once per API process. When its complete local cache is present, startup sets `HF_HUB_OFFLINE=1` before loading it. `EMBEDDING_MODEL_NAME` defaults to `intfloat/multilingual-e5-base`; override it only before indexing, because query and corpus embeddings must use the same model. E5 applies a `query: ` prefix on queries and a `passage: ` prefix on passages automatically. After changing this setting, re-index compliance chunks with `python -m app.services.corpus_indexer` and ecosystem profiles with `python backend/scripts/reembed_all.py`.

After migrations and environment configuration, index the corpus with:

```powershell
python -m app.services.corpus_indexer
```

The first run downloads the configured sentence-transformer weights to the local model cache. It does not write model weights into the repository.

## Backend slices 0 to 4

- Accounts: `POST /api/v1/auth/register/{role}`, `POST /api/v1/auth/linkedin/{role}`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/users/me`, `POST /api/v1/users/me/consent/withdraw`, and `POST /api/v1/users/me/deletion-request`. Registration requires explicit consent; public roles are founder, talent, mentor, and investor, while admin is never selectable. Deletion disables the account immediately and schedules the step 9 purge after 30 days.
- Founder data: `PUT /api/v1/founders/me/profile` and `POST/GET /api/v1/founders/me/startups`; startup updates use `PATCH /api/v1/founders/me/startups/{id}`.
- Compliance: `POST /api/v1/compliance/questions`; sources are indexed by `python -m app.services.corpus_indexer`.
- Matching: mentors, investors, and talent save an opt-in profile at `PUT /api/v1/matching/me/profile`. Founders get up to three ranked candidates at `GET /api/v1/matching/startups/{startup_id}` and may send a request with `POST /api/v1/matching/{match_id}/request`. The recipient accepts with `/accept` or declines with `/decline`. The first call to the existing `/accept` endpoint still starts a request for older clients. Contact email appears only after the requester and recipient have both accepted.
- Readiness: `POST /api/v1/startups/{startup_id}/readiness` creates a versioned assessment; `GET` on the same path returns history.
- Pitch: `POST /api/v1/pitch/sessions` starts practice, `POST /api/v1/pitch/sessions/{id}/turns` continues it, `POST /api/v1/pitch/sessions/{id}/abandon` preserves an incomplete transcript, and `GET /api/v1/pitch/history` returns sessions and scores.
- Market research: configure `FIRECRAWL_API_KEY`, then founders can create a cited evidence report with `POST /api/v1/market-research` using `startup_id` and a research `question`. Source evidence and the separate interpretation are saved; `GET /api/v1/startups/{startup_id}/market-research` returns that founder's history. Apply migrations with `python -m alembic upgrade head` before using it.
- Resume optimizer: talent users send a PDF as the raw request body to `POST /api/v1/resumes/optimize?target_role=Backend%20Engineer` with `Content-Type: application/pdf` and `X-Resume-Processing-Consent: true`. The 5 MiB upload cap, PDF signature, page/text limits, and exact source lines are checked. PDFs are stored under `backend/.private/resumes` (or `RESUME_STORAGE_DIR`), never served by the API; `GET /api/v1/resumes/history` lists suggestions and `DELETE /api/v1/resumes/{id}` removes the record and file. Scanned PDFs and DOCX are not supported in this slice. Apply migrations before use.
- Job board: verified founders create listings with `POST /api/v1/startups/{startup_id}/jobs`, view startup listings at `GET /api/v1/startups/{startup_id}/jobs`, edit or close a listing with `PATCH /api/v1/jobs/{job_id}`, and delete it with `DELETE /api/v1/jobs/{job_id}`. Talent can browse open listings at `GET /api/v1/jobs`, save/unsave via `POST/DELETE /api/v1/jobs/{job_id}/save`, apply at `POST /api/v1/jobs/{job_id}/applications`, and see saved listings and application status at `GET /api/v1/jobs/saved` and `GET /api/v1/jobs/applications/me`. Founders review applicants at `GET /api/v1/startups/{startup_id}/job-applications` and update status with `PATCH /api/v1/job-applications/{application_id}`. Apply migrations before use.
- Profile verification: mentors, investors, and talent opt in with `POST /api/v1/verification/me` after creating a matching profile. Talent stores an optional GitHub link at `PUT /api/v1/talent/me/profile`. Verification evaluates five versioned signals, stores each input/outcome/reason in `verification_signals`, checks the submitted HTTPS portfolio through Firecrawl and the LLM Gateway, and exposes score, band, status, threshold version, and reason at `GET /api/v1/verification/me`. Auto-rejected users can submit one appeal at `POST /api/v1/verification/me/appeals`; authenticated users can report a profile at `POST /api/v1/verification/profiles/{user_id}/reports`. Configure `FIRECRAWL_API_KEY`, the Gemini key/model, and optional verification thresholds/weights. A reviewer must manually cross-check submitted SECP entity details; the default fake SECP checker keeps that signal pending until Step 5. Apply migrations before use.
- Startup verification: a founder requests review at `POST /api/v1/founders/me/startups/{startup_id}/verification-request` and reads the latest result with `GET` on that path. Admins review `GET /api/v1/admin/startups/verification-queue` and decide with `POST /api/v1/admin/startups/{request_id}/decision`. Only the startup owner can request review; approval enables verified-founder job posting.
- Admin setup: create an administrator from the backend virtual environment with `python ../scripts/create_admin.py admin@example.com "Admin Name"`. The command reads `CARNET_ADMIN_PASSWORD` or prompts with a hidden password entry, refuses existing email addresses, and writes a consent audit row with source `admin_cli`. There is no public admin registration route.
- Batch 1 dashboard reads: mentors use `GET /api/v1/mentors/me/requests`, investors use `GET /api/v1/investors/me/founders`, and talent uses `GET /api/v1/talent/me/matches`. The existing `GET /api/v1/matching/me` remains available for all four roles and is forbidden to admins.
- Batch 1 account and appeals: `PATCH /api/v1/users/me` updates the caller's name, `POST /api/v1/users/me/password` changes the password and invalidates old tokens, and admins use `GET /api/v1/admin/appeals` plus `POST /api/v1/admin/appeals/{appeal_id}/decision` to review profile appeals.
- Public contact: `POST /api/v1/contact` accepts a name, email, and message without authentication. It is limited to five requests per hour per IP and stores the message before optional notification. Messages are deleted after 90 days by the scheduled purge task.
- Guides: authenticated users get the shared Markdown guide and a role-specific guide from `GET /api/v1/guides`. Guide bodies are loaded from `backend/guides/`.
- Demo data: after migrations, set `DEMO_SEED_PASSWORD` in the shell to a local secret with at least 12 characters and run `python ../scripts/seed_demo.py` from `backend/`. The seed creates fictional `@example.com` accounts for all five roles, including Maryam Siddiqui as the demo admin, plus matching profiles and embeddings. It can be rerun safely and is for disposable demo databases only. Use `scripts/create_admin.py` for a separate non-demo admin. Contact messages are retained for 90 days and purged by Celery Beat. Guides are Markdown files in `backend/guides/` and are returned by `GET /api/v1/guides` for the signed-in user role. Set `ADMIN_CONTACT_EMAIL` to enable optional SMTP notifications; SMTP host and sender are required, and username/password must be set together. SMTP delivery errors do not remove the saved message.

For the Next.js client, configure `CORS_ALLOWED_ORIGINS` as a comma-separated list (default `http://localhost:3000`). Google, GitHub, and LinkedIn OAuth use real providers when their credentials are configured; otherwise the provider route returns HTTP 503. Test providers are injected by tests and are not selectable from runtime configuration.

Matching, readiness, and pitch use the configured embedding model or Gemini key when the relevant feature needs them. These providers are not called in the test suite. Use PostgreSQL with pgvector for the production retrieval path; SQLite is only used for local unit tests. Investors only receive verified startups with a saved readiness assessment. Startup verification is provided by the later verification feature, so unverified startups return no investor matches.

## Batch 3 readiness, corpus allowlist, and load checks

Startup readiness uses the canonical `ml/readiness/prompt_v1.py` and `rubric_v1.json`; the image copies these files from the repository root into `/app/ml/readiness`. The backend translates rubric dimension `business_model` to the existing response field `business_model_coherence` and enforces the stored `rubric_version` as `readiness-v1`, independent of model output. Generation failures in readiness and pitch log the exception and configured model before returning the existing 502 response. The API request and response shape is unchanged. The evaluation CSV currently has no labeled ideas, so no Spearman statistic is claimed.

Corpus indexing now validates each active manifest source as HTTPS and checks its hostname against the issuer entry in `backend/app/config/scrape_whitelist.json`. It reads only committed corpus files and does not fetch URLs. To add a source, update the allowlist and manifest together and review the source before indexing.

For a local load run, start the API against a disposable database, apply migrations, and seed it with the documented demo script. Create a private JSON file outside the repository containing an array of `{ "token": "...", "path": "/api/v1/matching/me" }` objects. Each object represents one authenticated virtual client. Then run `python scripts/load_test.py --base-url http://127.0.0.1:8000 --cases C:/private/load-cases.json --concurrency 50 --iterations 5`. Use the seeded match route path for a founder match query only on a disposable database, because recommendation reads can persist match records. The script prints request count, status counts, throughput, median, p95, p99, and maximum latency; `--output` may write results outside the repository. It does not print bearer tokens.

NFR-2's local queue cap is verified with 50 concurrent synthetic calls against the five-slot queue in pytest. This does not measure Gemini's provider latency. Current measured and pending results are recorded in `docs/batch3-load-test.md`. Do not send load to a live Gemini account as part of this procedure.

## Batch 2 password reset and OAuth

After migrations, password reset email requires `PASSWORD_RESET_URL`, `SMTP_HOST`, `SMTP_PORT`, and `SMTP_FROM_EMAIL`. `SMTP_USERNAME` and `SMTP_PASSWORD` must be configured together; `SMTP_STARTTLS` and `SMTP_TIMEOUT_SECONDS` are optional. The public forgot-password endpoint returns the same `202` message for known and unknown accounts when configured. `POST /api/v1/auth/reset-password` consumes a 30-minute single-use token and increments `token_version`.

To enable a provider, set its client ID, secret, and exact callback URI in the backend environment: `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `GOOGLE_OAUTH_REDIRECT_URI`; `GITHUB_OAUTH_CLIENT_ID`, `GITHUB_OAUTH_CLIENT_SECRET`, `GITHUB_OAUTH_REDIRECT_URI`; or `LINKEDIN_OAUTH_CLIENT_ID`, `LINKEDIN_OAUTH_CLIENT_SECRET`, `LINKEDIN_OAUTH_REDIRECT_URI`. The client first requests `GET /api/v1/auth/{provider}/state`, preserves the returned state through the provider callback, and sends it as `X-OAuth-State` with the existing authorization-code and consent JSON body. Google links to an existing account only when its email is authoritative to Google (Gmail or a verified Workspace `hd` claim). Provider tokens are not stored. Pytest mocks provider HTTP calls and does not require provider credentials.

For a clean local checkout, put Docker Compose values in the private repository-root `.env` and local API settings in `backend/.env`. Start the database and API as described above, apply `python -m alembic upgrade head` from `backend/`, then run `python -m pytest -q` there. No provider or SMTP account is needed to run tests.
