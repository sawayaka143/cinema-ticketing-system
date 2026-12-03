# BIS End-term: Individual Report — Sanzhar Saparkhan

| Field | Value |
|---|---|
| Student ID | 24B031998 |
| Full name | Saparkhan Sanzhar |
| GitHub username | [`@Sanzhar872`](https://github.com/Sanzhar872) |
| Team number and project name | Team 6 — Cinema Ticketing System (Alatau Cinema) |
| Repository link | https://github.com/sawayaka143/cinema-ticketing-system |

## 1. My role and my tasks

| Description |
|---|
| I was the **backend lead and the author of most application features** beyond the storefront. I joined as a collaborator, took the tasks the owner gave me and then the open backend tasks of the team, and later worked on the frontend as well (`AGENTS.md` opened `frontend/` to me in #104).<br><br>**Backend (FastAPI, SQLAlchemy, Alembic, Postgres):** the booking core — 10-minute seat hold with expiry and customer cancel, seat map, fake payment, QR ticket and staff check-in at the door, staff refund of a paid booking and the **customer's own cancellation of a paid booking with a refund**, ticket types and discounts (student / child / staff), "My bookings", phone normalisation, the seat-must-be-in-the-hall trigger; the whole **manager/admin API** (movies, halls and seat layouts, screenings, occupancy report, sales per period, Excel export, poster upload to Supabase Storage); the demo Kaspi QR payment; the IMAX hall layout, a safe relayout command and the **2D / 3D / IMAX hall formats** with a sync command that is safe on a live database.<br><br>**Frontend (React, TypeScript, Three.js):** the demo Kaspi QR pay page, the **3D hall view** (fly to a seat, see the screen from it), the **cancel-and-refund step on the booking page**, the storefront's showtime and day-tab layout, and the **admin panel** at `/admin` (sales dashboard with Excel export, movies, showtimes, poster upload), its design fixes and its Russian/Kazakh translation.<br><br>Every endpoint got a success and a failure test (the project rule), every API change regenerated `openapi.json` and `schema.d.ts`, and every change went issue → branch → PR → green CI. In total: **20 merged PRs** and 18 issues closed (16 opened by me, 2 assigned to me by the owner). |

## 2. Evidence table

| What I did | Link to the proof in GitHub |
|---|---|
| 10-minute hold expiry (pg_cron + lazy check) and customer cancel | PR [#47](https://github.com/sawayaka143/cinema-ticketing-system/pull/47) (closes #46) |
| Trigger: a ticket's seat must be in its screening's hall | PR [#48](https://github.com/sawayaka143/cinema-ticketing-system/pull/48) (closes #21) |
| Seat map, 10-minute hold and fake payment | PR [#50](https://github.com/sawayaka143/cinema-ticketing-system/pull/50) (closes #49) |
| QR ticket per booking and staff check-in at the door | PR [#52](https://github.com/sawayaka143/cinema-ticketing-system/pull/52) (closes #51) |
| Manager panel API: movies, screenings, occupancy report (audited) | PR [#54](https://github.com/sawayaka143/cinema-ticketing-system/pull/54) (closes #53) |
| Manager panel API: halls and seat layouts | PR [#56](https://github.com/sawayaka143/cinema-ticketing-system/pull/56) (closes #55) |
| Ticket types and discounts: student, child, staff | PR [#58](https://github.com/sawayaka143/cinema-ticketing-system/pull/58) (closes #57) |
| `GET /api/me/bookings` for "My bookings" | PR [#60](https://github.com/sawayaka143/cinema-ticketing-system/pull/60) (closes #59) |
| Phone numbers normalised to `+7XXXXXXXXXX` | PR [#61](https://github.com/sawayaka143/cinema-ticketing-system/pull/61) (closes #24) |
| Staff refund of a paid booking (cashier/manager) | PR [#63](https://github.com/sawayaka143/cinema-ticketing-system/pull/63) (closes #62) |
| Demo Kaspi QR payment: invoice token and pay page API (+ migration) | PR [#100](https://github.com/sawayaka143/cinema-ticketing-system/pull/100) (closes #99) |
| Demo Kaspi QR on the booking page and the phone pay page | PR [#102](https://github.com/sawayaka143/cinema-ticketing-system/pull/102) (closes #101) |
| Every hall IMAX style (3 + 8 + 3, 9 rows) and a safe relayout command | PR [#107](https://github.com/sawayaka143/cinema-ticketing-system/pull/107) (closes #105) |
| 3D hall view (Three.js + GSAP): pick a seat and see the screen from it | PR [#108](https://github.com/sawayaka143/cinema-ticketing-system/pull/108) (closes #106) |
| Admin API: sales per period, Excel export, poster upload | PR [#137](https://github.com/sawayaka143/cinema-ticketing-system/pull/137) (closes #135) |
| Admin panel `/admin`: dashboard, Excel, movies, showtimes | PR [#138](https://github.com/sawayaka143/cinema-ticketing-system/pull/138) (closes #136) |
| Admin dashboard design: chart scale, comparisons, phone layout | PR [#179](https://github.com/sawayaka143/cinema-ticketing-system/pull/179) (closes #178) |
| Admin panel in Kazakh and Russian | PR [#181](https://github.com/sawayaka143/cinema-ticketing-system/pull/181) (closes #180) |
| Customers cancel their own paid booking (whole booking, before the show and check-in) with a refund; two-step confirm on the booking page | PR [#182](https://github.com/sawayaka143/cinema-ticketing-system/pull/182) (closes #154) |
| Halls as 2D / 3D / IMAX with a safe `--hall-types` sync; showtimes fill the movie card; even day tabs | PR [#183](https://github.com/sawayaka143/cinema-ticketing-system/pull/183) (closes #155) |

## 3. Two pieces of my code

### Code piece 1

| Field | Details |
|---|---|
| Link to the file and lines | [`backend/app/api/bookings.py` L257–L322 — `hold_seats`](https://github.com/sawayaka143/cinema-ticketing-system/blob/0d42800a8771941a2e8274b52bb5d56cb00dc2ba/backend/app/api/bookings.py#L257-L322) |
| What it does (in simple words) | Holds the seats a customer picked for 10 minutes. It checks the request (1–10 seats, no duplicates, the screening exists and hasn't started, every seat is in that screening's hall, the ticket types are allowed), works out each ticket's price (VIP, discount, family/group deal), frees holds that already expired, and then creates one booking with one ticket per seat **in a single transaction**. The database's `UNIQUE (screening_id, seat_id)` makes a double booking impossible: if someone was faster, everything rolls back and the API answers **409 "A seat is already taken"**. |
| How I checked that it works | Tests in `backend/tests/test_hold_and_pay.py`: `test_hold_free_seats` (201, tickets created) and `test_hold_taken_seat_is_409_and_rolls_back` — a second customer asks for A2 + A1 while A1 is held, gets 409, and no booking of theirs is left (A2 is not half-held). The whole suite runs on a fresh migrated database in CI and locally. |
| What I changed (for example after AI) and why | The first version built the tickets from ORM objects inside `add_all` **after** the lazy expiry check. That check commits, which expires those objects, so SQLAlchemy reloaded them and autoflushed **before** the `try`, and the `IntegrityError` for a taken seat escaped as a 500. I moved the values into plain tuples first ("Plain values first…", L282) and wrapped only the insert in `try`, so a taken seat is always a clean 409. |

### Code piece 2

| Field | Details |
|---|---|
| Link to the file and lines | [`backend/app/api/admin_sales.py` L65–L127 — `_period` and `_sales`](https://github.com/sawayaka143/cinema-ticketing-system/blob/0d42800a8771941a2e8274b52bb5d56cb00dc2ba/backend/app/api/admin_sales.py#L65-L127) |
| What it does (in simple words) | Counts ticket sales for the admin dashboard and the Excel export. A sale is a **paid** booking, counted on the day its payment succeeded **in Almaty time** (refunded bookings drop out). One SQL query groups bookings, tickets and revenue by day and movie; Python then fills the days without sales with zeros, adds up the totals and sorts movies by revenue. `_period` gives defaults (last 30 days) and rejects a backwards period or one longer than 366 days with 400. |
| How I checked that it works | `backend/tests/test_admin_sales.py`: totals per day and per movie, including a payment at **00:30 Almaty** (still the previous day in UTC) and a refunded booking that must not count; 400 for bad periods, 403 for a cashier; the export opens as a valid `.xlsx`. I also opened the exported file in openpyxl (real dates, money format, bold total) and checked the dashboard in the browser with a month of demo sales. |
| What I changed (for example after AI) and why | Grouping by `paid_at` in UTC would have put late-evening sales on the wrong day, so I grouped by `date(timezone('Asia/Almaty', paid_at))` and added the midnight test. For the Excel file I chose a small `.xlsx` writer on the standard library (`zipfile` + XML) instead of adding `openpyxl` to the Vercel deployment; after openpyxl warned "no default style" I added full style records and a `Normal` cell style so Excel opens it cleanly. |

## 4. One bug I fixed

| Field | Details |
|---|---|
| What went wrong | Holding a seat that someone had just taken returned **500 Internal Server Error** instead of **409 Conflict**, so the customer saw a crash instead of "A seat is already taken, pick again". |
| How I found the cause | The 409 test failed with an `IntegrityError` raised from a line *before* my `try`. Reading the traceback showed SQLAlchemy **autoflush**: the lazy expiry check commits, the commit expires the loaded ORM objects, and touching them inside `add_all(...)` reloaded and flushed the pending tickets outside the `try/except`. |
| How I fixed it | Compute the plain values (seat id, ticket type id, price, screening id, customer id) before the lazy check, and keep only `add`, `flush`, `add_all` and `commit` inside the `try`; a unique violation on `ticket_seat_taken` becomes 409, anything else is re-raised. The test passes and the comment at L282 explains why the order matters. |
| Link to the commit | [`bdf97b0` — PR #50](https://github.com/sawayaka143/cinema-ticketing-system/commit/bdf97b09d642d1ec2eb76cf5489d304358bd5529); current code: [bookings.py L282–L313](https://github.com/sawayaka143/cinema-ticketing-system/blob/0d42800a8771941a2e8274b52bb5d56cb00dc2ba/backend/app/api/bookings.py#L282-L313) |

## 5. How I used AI

| Task | AI tool | What AI gave me | What I checked or changed |
|---|---|---|---|
| Backend features (hold/expiry, refunds, QR check-in, manager/admin APIs, sales and Excel export, poster upload) | Claude Code (Opus 5.5) | Drafts of endpoints, migrations and pytest tests following `AGENTS.md` and `docs/schema-decisions.md` | Read every diff; ran `ruff`, `pytest` (on a fresh migrated database, like CI) and regenerated `openapi.json`; fixed the autoflush 409 bug, the UTC-vs-Almaty day bug and tests that counted audit rows table-wide; asked for a success **and** a failure test for every endpoint |
| 3D hall view (Three.js + GSAP) | Claude Code | Scene code: seats from the API's `grid_row/grid_col`, curved screen, camera fly-to-seat, 180° look-around, WebGL fallback | Tested in the browser on desktop and phone width; asked for an IMAX layout, a top-down overview, a closer screen and rounder seats; rejected a "leather" seat look that looked worse |
| Admin panel frontend, design fixes and RU/KZ translation | Claude Code | React components, CSS, 109 translation keys, locale-aware dates and plural forms | Checked every screen in the browser in EN/RU/KZ, light and dark, desktop and phone; found and fixed a price field that rejected 2500, labels that broke lines, a chart without a scale and a table that scrolled sideways on phones; Kazakh texts should still be read by a native speaker |
| Demo Kaspi QR payment | Claude Code | Invoice token API, QR on the booking page, a demo pay page | Refused an exact copy of the real Kaspi app (impersonation) and kept a clearly labelled demo; tested the full flow phone → pay → tickets appear |

## 6. What I learned

| Reflection |
|---|
| I learned to let the **database** enforce the rules that must never break (unique seat per screening, seat in the screening's hall, no overlapping screenings) and to keep the API thin around them, with a clear status code for every failure (400 / 401 / 403 / 404 / 409). I learned how SQLAlchemy sessions really behave (commit expires objects, autoflush) and why time zones matter for money reports. On the frontend I learned Three.js basics (instanced meshes, camera tweens, view offsets) and that a dashboard needs scales, comparisons and a phone layout, not only numbers. I also learned to work like a real team: one issue → one branch → one PR, small reviewable changes, regenerated API types, green CI before merge, and to use AI as a fast pair programmer whose every change I still read, test and can explain. |

- [x] I confirm that this report is my own work and that I can explain everything in it.
