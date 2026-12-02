# Demo day checklist

Run these before the evaluation.

## Start order
1. Start Docker Desktop, then `docker compose up -d db redis`.
2. Backend: `cd backend`, then `.\.venv\Scripts\python.exe -m alembic upgrade head`, then `.\.venv\Scripts\python.exe -m uvicorn app.main:app --env-file .env --port 8000`. Wait for "Application startup complete".
3. Frontend: `cd frontend`, then `npm run dev`.
4. Email catcher for verification and reset links: `python -m aiosmtpd -n -l 127.0.0.1:1025`.
5. Open `http://localhost:3000`, not 127.0.0.1, so Google, GitHub and LinkedIn sign-in work.

## Database
1. Use Postgres only. Confirm `DATABASE_URL` in `backend\.env` points to the Docker database.
2. `.\.venv\Scripts\python.exe -m alembic current` must show `0024 (head)` once the reranker branch is merged.
3. `backend/app.db` is a local SQLite fallback and is not in git. Do not use it for the demo.

## Checks
1. Backend: `.\.venv\Scripts\python.exe -m pytest -q` in `backend`.
2. Frontend: `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npx playwright test` in `frontend`.
3. Sign in as each role (founder, mentor, investor, talent, admin) and open the dashboard.
4. After the 0024 merge: save a startup with team size and the SECP or NTN box, reload, and confirm the values stay.
