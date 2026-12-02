# AI Usage Log

This file documents how AI tools were used across the **Cinema Ticketing System** repository.
Each team member is responsible for keeping their own section accurate and honest.

---

## Aldiyar Yeskenov (`@sawayaka143`)

- **AI harnesses & tools:** Claude Code, Antigravity (including browser-pane screenshot/HTML inspection and Matt Pocock's engineering agent skills for spec review and code quality).
- **Models used:** Gemini 4 Hydrogen (primary), Opus 5.5, Neon, Fable 5.2, 3.8 Flash, Haiku.
- **Used for:**
  - **UI/UX design & frontend implementation:** Shared Kino.kz screenshots as a mood board to plan the editorial cinema aesthetic, scaffold React + TypeScript components, build EN/KZ/RU i18n, and polish desktop and mobile viewports (360–430px) using browser-pane screenshots and targeted HTML inspection.
  - **Planning & spec review:** Used grilling prompts on specs and GitHub issues to catch edge cases before implementation.
  - **Backend & testing:** Scaffolded FastAPI endpoints, generated `pytest` test cases, and assisted with debugging (e.g., production latency between Vercel `iad1` and Supabase `eu-west-1`).
- **What I checked or changed:**
  - Verified all UI changes visually in the browser across desktop and mobile viewports and fixed layout/hit-target bugs manually.
  - Ran `npm run lint`, `npm run typecheck`, `npm run build`, `ruff check`, `ruff format --check`, Alembic migrations, and `pytest` before merging.
  - Corrected AI-generated Kazakh/Russian translations, enforced `ui/` design-system primitives, and kept changes aligned with `docs/schema-decisions.md`.

---

## Other Team Members

*(Teammates: please add your own section via an assigned issue and PR.)*

- **Sanzhar Saparkhan (`@Sanzhar872`):** _Pending_
- **Zhakhongir Shakarbekov (`@Zhakha749`):** _Pending_
- **Ulan Abiltayev (`@Ransa19`):** _Pending_
- **Akzhol Idakhan (`@akzhol01`):** _Pending_
