# Cinema Ticketing System

| Field | Value |
|---|---|
| Lecture day and time | Friday, 09:00–12:00 |
| Group | Group 6 |
| Team number | Team 6 |
| Project name | Cinema Ticketing System |
| Live demo | https://cinema-web-zeta.vercel.app |

## Team

| Student ID | GitHub username | My contribution |
|---|---|---|
| 24B031763 | `sawayaka143` | Team lead and repo owner: Supabase, Vercel, CI/CD, database schema, frontend lead (desktop and mobile), core backend |
| 24B031998 | `Sanzhar872` | Backend lead: booking, hold/expiry, refunds, QR check-in, manager/admin APIs, demo Kaspi QR, 3D IMAX hall viewer, sales Excel export, admin RU/KZ |
| 24B032107 | `Zhakha749` | Frontend and booking features: 3D hall plan, ticket types, card form, family/group discounts, catalog filters, localization, DB table design, admin panel frontend |
| 24B032056 | `Ayalammn` | Styled 404 Not Found page (`NotFound.tsx`) |

## What the system does

Book cinema tickets online: pick a movie, a screening and seats on the hall map, hold them for 10 minutes, pay (simulated card or demo Kaspi QR), get QR tickets.
Customers can cancel their own paid bookings with a refund.
Managers and admins run movies, halls, screenings, check-in, refunds, staff roles, a sales export and the 7-day occupancy/revenue report.
The database prevents double-booking (`UNIQUE(screening_id, seat_id)`) and releases unpaid holds after 10 minutes.

## Demo components

| Component | Status | Where |
|---|---|---|
| 5+ functions | Works (program and details, 2D/3D seat map, 10-minute hold, card and Kaspi QR payment, QR tickets, self-cancel refund, saved cards, ticket types and discounts, audit log) | [`backend/app/api/`](backend/app/api), [`frontend/src/pages/`](frontend/src/pages) |
| Multi-language | Works: English, Kazakh, Russian across storefront, admin panel and 404 page | [`frontend/src/lib/i18n.tsx`](frontend/src/lib/i18n.tsx) |
| Search | Works: title search plus hall format, genre and age-rating filters, kept in the URL | [`frontend/src/pages/MoviesPage.tsx`](frontend/src/pages/MoviesPage.tsx) |
| Admin panel | Works: `/manager` and `/admin` (CRUD, report, QR check-in, refunds, Excel export, roles) | [`frontend/src/pages/ManagerPage.tsx`](frontend/src/pages/ManagerPage.tsx), [`AdminPage.tsx`](frontend/src/pages/AdminPage.tsx) |

## Documents

| Document | File |
|---|---|
| Brief | [`docs/brief.md`](docs/brief.md) |
| Aim, objectives, competitor analysis, SWOT | [`docs/end-term-group-report.md`](docs/end-term-group-report.md) (sections 2–3) |
| Use-case diagram | [`docs/diagrams/use-case.png`](docs/diagrams/use-case.png) |
| ER diagram | [`docs/diagrams/erd.png`](docs/diagrams/erd.png) |
| Database design | [`docs/schema-decisions.md`](docs/schema-decisions.md) |
| AI usage | [`AI_USAGE.md`](AI_USAGE.md) |

KBTU, Basics of Information Systems, team project.

| Part | Stack | Folder |
|---|---|---|
| Web app | React + Vite + TypeScript | [`frontend/`](frontend) |
| API | FastAPI + SQLAlchemy + Alembic | [`backend/`](backend) |
| Database & login | Supabase (Postgres + Auth) | — |
| Hosting | Vercel (two projects) | — |

**Start here:** [`TEAM.md`](TEAM.md) (how we work) → [`AGENTS.md`](AGENTS.md) (rules, who owns what) → [`docs/schema-decisions.md`](docs/schema-decisions.md) (database).

## Run locally

Tools: Python 3.12+, Node 22+, Git, a Supabase dev project (Postgres with `btree_gist` and `pg_cron`).
Examples of env files: [`backend/.env.example`](backend/.env.example), [`frontend/.env.example`](frontend/.env.example). No passwords or keys are committed.

Backend (Python 3.12+), with `backend/.env` filled from `.env.example` (dev database only):

```bash
cd backend
python -m venv .venv && . .venv/Scripts/activate   # macOS/Linux: . .venv/bin/activate
pip install -r requirements-dev.txt
alembic upgrade head
uvicorn app.main:app --reload
```

Frontend (Node 22+), with `frontend/.env.local` filled from `.env.example`:

```bash
cd frontend
npm install
npm run dev
```

Demo data: see [`seed/`](seed). After `alembic upgrade head`, run from `backend/`:

```bash
python -m app.seed
python -m app.seed_users   # needs SEED_USER_PASSWORD in backend/.env
```

Demo logins (created by `seed_users`): `customer@alatau.test`, `cashier@alatau.test`, `manager@alatau.test`, `admin@alatau.test`. The password is the `SEED_USER_PASSWORD` you set.
