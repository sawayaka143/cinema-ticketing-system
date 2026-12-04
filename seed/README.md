# Demo data

The demo data is created by scripts, not static files, so it always matches the current schema:

- `backend/app/seed.py`: movies, halls, seats and screenings (`python -m app.seed`, run from `backend/`)
- `backend/app/seed_users.py`: demo customer, manager and admin accounts (`python -m app.seed_users`, needs `SEED_USER_PASSWORD` in `backend/.env`)

No passwords are stored in the repository.
