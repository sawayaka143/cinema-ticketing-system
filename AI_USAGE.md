# AI Usage Log

This file documents how AI tools were used across the **Cinema Ticketing System** repository.
Each team member is responsible for keeping their own section accurate and honest.

---

## Aldiyar Yeskenov (`@sawayaka143`)

- **AI harnesses & tools:** Claude Code, Antigravity (including browser-pane screenshot/HTML inspection and Matt Pocock's engineering agent skills for spec review and code quality).
- **Models used:** Gemini 4 Hydrogen (primary), Opus 5.5, Neon, Fable 5.2, 3.8 Flash, Haiku.
- **Also used:** a spec-review ("grilling") skill to stress-test issue specs (hold expiry, seat conflicts, error states) before coding. It led to extra UX controls such as a Cancel Hold button, and I rejected abstractions we did not need.
- **Used for:**
  - **UI/UX design & frontend implementation:** Shared Kino.kz screenshots as a mood board to plan the editorial cinema aesthetic, scaffold React + TypeScript components, build EN/KZ/RU i18n, and polish desktop and mobile viewports (360–430px) using browser-pane screenshots and targeted HTML inspection.
  - **Planning & spec review:** Used grilling prompts on specs and GitHub issues to catch edge cases before implementation.
  - **Backend & testing:** Scaffolded FastAPI endpoints, generated `pytest` test cases, and assisted with debugging (e.g., production latency between Vercel `iad1` and Supabase `eu-west-1`).
- **What I checked or changed:**
  - Verified all UI changes visually in the browser across desktop and mobile viewports and fixed layout/hit-target bugs manually.
  - Ran `npm run lint`, `npm run typecheck`, `npm run build`, `ruff check`, `ruff format --check`, Alembic migrations, and `pytest` before merging.
  - Corrected AI-generated Kazakh/Russian translations, enforced `ui/` design-system primitives, and kept changes aligned with `docs/schema-decisions.md`.

---

## Zhakhongir Shakarbekov (`@Zhakha749`)

- **AI harnesses & tools:** Claude (claude.ai chat and agent mode, driving a GitHub Codespace terminal and the browser), Claude Code.
- **Models used:** Claude Opus 5.5.
- **Used for:**
  - **Database design (together with the team):** Planned the first table set (users and roles, movies, halls, seats, screenings, bookings, tickets, payments) and asked AI to review keys, relations and constraints. The agreed tables went into the first two Alembic migrations ([#25](https://github.com/sawayaka143/cinema-ticketing-system/pull/25), [#26](https://github.com/sawayaka143/cinema-ticketing-system/pull/26)) and `docs/schema-decisions.md`.
  - **Admin panel frontend and test data (together with Sanzhar, [#138](https://github.com/sawayaka143/cinema-ticketing-system/pull/138)):** Completed admin panel screens and entered test movies and showtimes to check the sales dashboard and the Excel export.
  - **3D hall ([#134](https://github.com/sawayaka143/cinema-ticketing-system/pull/134)):** Opening the 3D view from the best free seat, a clickable hall plan (mini-map) and a ticket type per seat.
  - **Bank card form ([#140](https://github.com/sawayaka143/cinema-ticketing-system/pull/140)):** `lib/card.ts` (card brand, Luhn check, number and expiry formatting, validation) and the `CardPayment` component with a live card preview, for the simulated payment.
  - **Family and group deals ([#142](https://github.com/sawayaka143/cinema-ticketing-system/pull/142)):** The −10% rule in `pricing.py`, `bundle` / `bundle_saving` in the booking API, `tests/test_bundles.py`, the seat-picker hint (`BundleHint`) and the deal line on the booking page.
  - **Catalog filters ([#174](https://github.com/sawayaka143/cinema-ticketing-system/pull/174), closes #158):** Title search, hall format, genre and age-rating filters on the program page, kept in the URL (shareable, back/forward), with a reset button, an empty state and EN/KZ/RU labels.
  - **Localization, UI and console 401 fixes ([#175](https://github.com/sawayaka143/cinema-ticketing-system/pull/175), closes #159):** Hall names and genres translated into RU/KZ (`lib/labels.ts`), movie-page day pills matched to the theme in light and dark mode, and the cause of the console 401 found (two pages called the API before the login session was known); fixed with an `enabled` option in `useApi`.
  - **Local testing setup:** Local Supabase + FastAPI + Vite in a GitHub Codespace, and drafting issues and PR descriptions in the repo templates.
- **What I checked or changed:**
  - Read every diff before it went into a PR and asked for changes when the behaviour was not what I wanted (the card form shows only for "Bank card"; family and group deals do not stack; staff tickets keep their own price; no database migration).
  - Tested each feature by hand in the local Codespace build: picked seats in 3D, held them, paid with the simulated card, and checked the deal math (2 adult + 2 child at 2 500 ₸ → 7 650 ₸, saving 850 ₸).
  - Ran `ruff check`, `ruff format --check` and `pytest` (backend), `oxlint`, `tsc -b` and `vite build` (frontend), regenerated `openapi.json` and `schema.d.ts`, and merged only with green CI.
  - Tested the filters by hand (typing, Back button, reload, Reset, KZ/RU, dark mode) and caught an AI bug: fast typing in the search box lost letters because the URL updated later than the input; fixed before the PR.
  - Reproduced the 401 in the browser's Network tab before the fix (two 401s per page) and confirmed no 401 after it.
  - Fixed AI mistakes: lines over the 100-character limit, and stacked PRs that had to target the previous PR's branch (#134 for #142, #174 for #175) so they did not mix changes.
  - Card data stays in the browser (only the method is sent to the API); I never gave real passwords or card numbers to the AI.

---

## Sanzhar Saparkhan (`@Sanzhar872`)

- **AI harnesses & tools:** Claude Code.
- **Models used:** Claude Opus 5.5.
- **Used for:**
  - **Backend features:** hold/expiry, customer and staff refunds, QR check-in, manager/admin APIs, sales and `.xlsx` export, poster upload.
  - **Frontend:** Three.js + GSAP 3D hall view, admin panel frontend, RU/KZ admin translation (109 keys), demo Kaspi QR payment.
- **What I checked or changed:**
  - Read every diff; ran `ruff` and `pytest` on a fresh migrated database; regenerated `openapi.json` and `schema.d.ts`.
  - Fixed an SQLAlchemy autoflush bug that caused a wrong 409 in `bookings.py`, UTC-vs-Almaty sales grouping and chart scales.
  - Rejected an AI draft that imitated Kaspi branding; we ship a clearly labelled demo instead.

---

## Tileuzhan Aiaulym (`@Ayalammn`)

- **Contribution:** styled 404 Not Found page (`NotFound.tsx`, #186).
- **AI tools, models, what was checked:** _To be filled in by Aiaulym (she must state honestly which AI tools she used, if any, and what she checked or changed)._

---

## Other Team Members

*(Not part of the end-term team table; add a section via an assigned issue and PR if you used AI in this repo.)*

- **Ulan Abiltayev (`@Ransa19`):** _Pending_
- **Akzhol Idakhan (`@akzhol01`):** _Pending_
