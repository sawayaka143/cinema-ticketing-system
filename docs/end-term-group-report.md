# BIS End-term: Group Report

## 1. Team

| Field | Value |
|---|---|
| Lecture day and time | Friday, 09:00–12:00 |
| Group number and name | Group 6 |
| Team number | Team 6 |
| Project name | Cinema Ticketing System |
| GitHub repository link (public) | https://github.com/sawayaka143/cinema-ticketing-system |
| Live deployment URL | https://cinema-web-zeta.vercel.app |

| # | Student ID | Full name | GitHub username | Role in the team |
|---|---|---|---|---|
| 1 | 24B031763 | Yeskenov Aldiyar | `@sawayaka143` | Team Lead, Repo Owner, Infrastructure & DevOps (Supabase, Vercel, CI/CD, secrets), Database Schema, UI/UX & Frontend Lead (desktop & mobile viewport, UX & performance), Backend Core & optimization |
| 2 | 24B031998 | Saparkhan Sanzhar | `@Sanzhar872` | Backend Lead & Application Features (booking, hold/expiry, refunds, QR check-in, manager/admin APIs, Demo Kaspi QR, 3D IMAX hall viewer, sales & Excel export) |
| 3 | 24B032107 | Shakarbekov Zhakhongir | `@Zhakha749` | Frontend & Booking Features (3D hall plan & ticket types per seat, bank card payment form, family/group discounts, catalog filters, localization & UI fixes), database table design (with the team), admin panel frontend & test data (with Sanzhar) |
| 4 | *[TBD]* | Tileuzhan Aiaulym | `@Ayalammn` | Localization / i18n (language switcher and page translations) |

## 2. Project overview

### Problem and users

| Cinema customers in Kazakhstan often face slow, cluttered booking flows, unclear seat perspectives, and double-booking or stuck-seat issues during popular premieres. At the same time, cinema managers lack a single operational view showing which upcoming screenings are under-occupied (< 30%) or near capacity (> 90%) so they can adjust halls and schedules in time. |
|---|

### Aim

| To build a reliable, database-enforced online cinema ticketing web application and manager operations panel that prevents double-booking, automatically releases unpaid seat holds after 10 minutes, and provides real-time 7-day occupancy and revenue reporting. |
|---|

### Objectives

| 1. Design and migrate a normalized PostgreSQL schema (`docs/schema-decisions.md`) with 14 tables, 3 SQL views, Row-Level Security (RLS), and database-level concurrency constraints (`UNIQUE(screening_id, seat_id)` and `btree_gist` overlap exclusion).<br>2. Implement a FastAPI REST backend with Supabase Auth JWT verification, a two-step **hold → pay** booking flow (10-minute expiry via `pg_cron` + lazy backend check), simulated card and demo Kaspi QR payment, QR ticket generation, and staff audit logging.<br>3. Build a responsive React + TypeScript frontend (desktop and mobile viewports) featuring an interactive 2D hall map, a Three.js 3D IMAX screen-perspective preview, saved cards, and EN/KZ/RU localization.<br>4. Deliver a Manager & Admin panel (`/manager`, `/admin`) for movie/hall/screening CRUD, QR door check-in, refunds, staff role management, sales Excel export, and the 7-day `screening_report`.<br>5. Enforce automated quality gates in GitHub Actions (260 `pytest` cases, `ruff`, `alembic` up/down/up, OpenAPI-to-TypeScript contract sync, `oxlint`, `tsc -b`, and Vite production builds). |
|---|

## 3. Analysis and design

### Competitor analysis

| Competitor | What they do well | Weak points | How we are different |
|---|---|---|---|
| **Kino.kz** | Wide cinema network coverage across Kazakhstan, clean movie discovery, familiar mobile UX | Cluttered checkout steps, no interactive 3D seat-to-screen perspective preview | Interactive Three.js 3D IMAX seat preview from the selected seat, plus a clean 10-minute hold countdown |
| **Ticketon.kz** | Supports multiple event types (cinema, concerts, theatre) and Kaspi/card payments | Heavy generalist UI not tailored specifically to cinema hall operations | Purpose-built cinema manager dashboard with a 7-day occupancy (< 30% / > 90%) decision report |
| **Chaplin Cinemas** | Direct cinema-chain branding and hall format filtering (2D/3D/IMAX) | Closed proprietary system with no open architectural/DB auditability | Database-enforced anti-double-booking (`UNIQUE` + `pg_cron` expiry), strict RLS, and full EN/KZ/RU i18n |

### SWOT

| Strengths | Weaknesses |
|---|---|
| • Database-enforced concurrency (`UNIQUE(screening_id, seat_id)`, `btree_gist` overlap guard, `pg_cron` 10-min hold expiry).<br>• Full-stack type safety (`openapi.json` → `schema.d.ts`) and 260 automated backend tests.<br>• 3D IMAX seat preview, demo Kaspi QR flow, full mobile viewport optimization, and EN/KZ/RU localization. | • Simulated payment providers (card & demo Kaspi QR) instead of a live acquiring gateway.<br>• Storefront relies on date/format filters rather than a full-text keyword search bar.<br>• Uneven contribution distribution; core infrastructure and critical path were carried primarily by the Team Lead and Backend Lead. |

| Opportunities | Threats |
|---|---|
| • Integrate a real payment gateway (Kaspi Pay / Freedom Pay) and email/PDF ticket delivery.<br>• Add PostHog funnel analytics to measure hold-to-payment drop-off.<br>• Expand to multi-branch cinema chains. | • Cold-start / cross-region latency between serverless functions and database if not pooled/optimized.<br>• Last-minute scope creep or unreviewed PRs before the Week 15 defense. |

### Use-case diagram

| Field | Value |
|---|---|
| Diagram | ![Use-Case Diagram](diagrams/use-case.png) |
| Link to the file in GitHub | https://github.com/sawayaka143/cinema-ticketing-system/blob/main/docs/diagrams/use-case.png |

### ER diagram

*(Updated from the Week 9 Task 09 draft `docs/task09-erd.png` to match the implemented 14-table, 3-view schema in `docs/schema-decisions.md` and Alembic migrations.)*

| Field | Value |
|---|---|
| Diagram | ![ER Diagram](diagrams/erd.png) |
| Link to the file in GitHub | https://github.com/sawayaka143/cinema-ticketing-system/blob/main/docs/diagrams/erd.png |

## 4. Architecture and technologies

| Diagram |
|---|
| ![System Architecture](diagrams/architecture.png) |

| Technology | Used for | Why we chose it |
|---|---|---|
| **React 19.3 + Vite 8.3 + TypeScript 7.0** | Customer web app and manager/admin UI (`frontend/`) | Fast dev feedback, strict static typing, and generated API types from `openapi.json` (`openapi-fetch`). |
| **Three.js 0.187 + GSAP 3.15** | 3D IMAX hall perspective preview and UI motion | Lets customers preview the screen angle from their chosen seat before holding tickets. |
| **FastAPI 0.162 (Python 3.12)** | REST API, business rules, auth & media proxy (`backend/`) | High-performance typed endpoints, automatic OpenAPI export, and clean dependency injection. |
| **SQLAlchemy 2.1 + Alembic 1.20 + psycopg 3.3** | ORM models, schema migrations, and Postgres queries | Reproducible up/down/up migrations tested in CI and safe `Decimal` / `timestamptz` handling. |
| **Supabase (Postgres + Auth + Storage)** | Relational database, JWT authentication, and `posters`/`avatars` buckets | Managed Postgres with `btree_gist`, `pg_cron`, and strict RLS (zero browser policies). |
| **Vercel + GitHub Actions** | Hosting (`cinema-web`, `cinema-api`) and CI/CD quality gates | Automatic PR previews, lint/test/contract checks, and migration-first production deploys. |

## 5. Demo components

| Component | Status | What is done | Link to the code in GitHub |
|---|---|---|---|
| **5 or more functions** | **Works** | 1. Movie program & details (`MoviesPage`, `MoviePage`)<br>2. 2D hall seat map + 3D IMAX preview (`ScreeningPage`)<br>3. 10-minute seat hold with live countdown (`bookings.py`)<br>4. Simulated Card & Demo Kaspi QR payment (`BookingPage`, `FakeKaspiPage`)<br>5. QR ticket generation & door check-in (`BookingsPage`, `ManagerPage`)<br>6. Saved bank cards & profile settings (`cards.py`, `SettingsPage`)<br>7. Ticket types & family/group bundle discounts (`bookings.py`)<br>8. Staff audit log, sales Excel export & role management (`AdminPage`) | [`backend/app/api/`](https://github.com/sawayaka143/cinema-ticketing-system/tree/main/backend/app/api)<br>[`frontend/src/pages/`](https://github.com/sawayaka143/cinema-ticketing-system/tree/main/frontend/src/pages) |
| **Multi-language** | **Works** | Full **English (`en`)**, **Kazakh (`kk`)**, and **Russian (`ru`)** localization with locale-aware date/time formatting and persistent language switcher. | [`frontend/src/lib/i18n.tsx`](https://github.com/sawayaka143/cinema-ticketing-system/blob/main/frontend/src/lib/i18n.tsx) |
| **Search** | **Works** | The program page has a filter bar: **title search**, **hall format** (`2D` / `3D` / `IMAX`), **genre** and **age rating**, combined with the **date** tabs and kept in the URL (#174). The manager showtimes panel also supports movie title search (`AdminShowtimes`). | [`frontend/src/pages/MoviesPage.tsx`](https://github.com/sawayaka143/cinema-ticketing-system/blob/main/frontend/src/pages/MoviesPage.tsx) |
| **Admin panel** | **Works** | Manager & Admin panels (`/manager`, `/admin`) with 7-day occupancy/revenue report (< 30% / > 90% flags), movie/hall/screening CRUD, QR check-in, refunds, sales Excel export, and staff role management. | [`frontend/src/pages/ManagerPage.tsx`](https://github.com/sawayaka143/cinema-ticketing-system/blob/main/frontend/src/pages/ManagerPage.tsx)<br>[`frontend/src/pages/AdminPage.tsx`](https://github.com/sawayaka143/cinema-ticketing-system/blob/main/frontend/src/pages/AdminPage.tsx) |

### Screenshots

Live production screenshots captured from [https://cinema-web-zeta.vercel.app](https://cinema-web-zeta.vercel.app):

| View | Screenshot |
|---|---|
| **Movie Program (Desktop)** | ![Movie Program Desktop](screenshots/program-desktop.png) |
| **Movie Program (Mobile 390px)** | ![Movie Program Mobile](screenshots/program-mobile.png) |
| **Movie Details & Showtimes** | ![Movie Detail](screenshots/movie-detail.png) |
| **3D IMAX Hall Viewer & Seat Selection** | ![3D IMAX Hall Viewer](screenshots/seat-map.png) |

## 6. How to run the project

| Field | Details |
|---|---|
| Tools needed (and versions) | • **Python** 3.12+ (`backend/pyproject.toml`)<br>• **Node.js** 22+ & **npm** (`frontend/package.json`)<br>• **Git** & a **Supabase dev project** (Postgres with `btree_gist` & `pg_cron` enabled) |
| Setup and start commands | **1. Backend (`backend/`):**<br>`cp backend/.env.example backend/.env` *(fill dev `DATABASE_URL`, `SUPABASE_URL`, etc.)*<br>`cd backend && python -m venv .venv && .venv\Scripts\activate`<br>`pip install -r requirements-dev.txt && alembic upgrade head`<br>`uvicorn app.main:app --reload`<br><br>**2. Frontend (`frontend/`):**<br>`cp frontend/.env.example frontend/.env.local` *(fill `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)*<br>`cd frontend && npm install && npm run dev` |
| Demo login (user) | `customer@alatau.test` *(seeded locally via `python -m app.seed_users` using `SEED_USER_PASSWORD` in `backend/.env`)* |
| Demo login (admin) | `manager@alatau.test` / `admin@alatau.test` *(seeded locally via `python -m app.seed_users`)* |

## 7. AI use and testing

### How we used AI

*(Matches [`AI_USAGE.md`](https://github.com/sawayaka143/cinema-ticketing-system/blob/main/AI_USAGE.md). Each team member is responsible for documenting their own AI usage.)*

| AI tool | Used for | What we checked or changed |
|---|---|---|
| **Claude Code & Antigravity** (Gemini 4 Hydrogen, Opus 5.5, Neon, Fable 5.2, 3.8 Flash, Haiku) — *Aldiyar Yeskenov* | UI/UX layout planning (Kino.kz mood board), React/TypeScript component scaffolding, mobile viewport optimization (360–430px), EN/KZ/RU i18n, FastAPI endpoint scaffolding, `pytest` generation, and debugging production API latency | Verified every UI change visually in desktop and mobile viewports, closed UX gaps manually, corrected AI-generated Kazakh/Russian strings, enforced `ui/` primitives, and ran `ruff`, `pytest`, `oxlint`, `tsc -b`, and `vite build` before merging. |
| **Spec-review & grilling skills** — *Aldiyar Yeskenov* | Stress-testing GitHub issue specs and edge cases (hold expiry, seat conflicts, error states) before writing code | Added missing UX controls (e.g., Cancel Hold button), aligned all endpoints with `docs/schema-decisions.md`, and rejected unnecessary abstractions. |
| **Claude (claude.ai agent mode + Codespace, Claude Code)** (Opus 5.5) — *Zhakhongir Shakarbekov* | Database table design review with the team (→ migrations #25, #26), admin panel frontend and test data with Sanzhar (#138), 3D hall plan and ticket type per seat (#134), bank card form with Luhn check (#140), family/group −10% deals with tests (#142), catalog filters (#174), hall/genre translations, movie-page day pills and the console 401 fix (#175), local Supabase + Codespace setup | Read every diff, tested each flow by hand in a local Codespace build (e.g. 2 adult + 2 child → 7 650 ₸, −850 ₸), ran `ruff`, `pytest`, `oxlint`, `tsc -b` and `vite build`, regenerated `openapi.json` / `schema.d.ts`, fixed AI mistakes (line length, stacked PR base, lost letters in the search box), checked the 401 in the Network tab before and after the fix; card data never leaves the browser. |

### How we tested

| Test | What we checked | Result |
|---|---|---|
| **Backend test suite (`pytest`)** | 260 collected test cases across 24 test modules (`backend/tests/`): booking holds/409 conflicts, hold expiry, simulated card & Kaspi QR payment, saved cards, staff check-in/refunds, overlap exclusion, and dependency sync | **Pass** (verified in CI on `main`) |
| **Database migrations (`alembic`)** | Full `alembic upgrade head` → `downgrade base` → `upgrade head` cycle against Postgres | **Pass** (verified in CI) |
| **Backend lint & format (`ruff`)** | `ruff check .` and `ruff format --check .` | **Pass** (verified in CI) |
| **API contract & Frontend build** | `openapi.json` ↔ `frontend/src/api/schema.d.ts` sync, `oxlint`, `tsc -b` (strict TypeScript), and `vite build` | **Pass** (verified in CI) |

## 8. Known problems and plan until the final

| Problem or task | Who | Priority | Deadline |
|---|---|---|---|
| Complete individual sections in `AI_USAGE.md` | Sanzhar, Aiaulym | High | Before Friday 09:00 |
| Add `e2e/` Playwright smoke tests and PostHog booking-funnel analytics | Aldiyar | Medium | Week 14–15 |
| Rehearse 9 defence questions (`docs/status-checks/final-defence.md`) and live demo | Whole team | High | Week 15 Demo |

- [x] We confirm that everything in this report is true and can be found in our GitHub repository.
