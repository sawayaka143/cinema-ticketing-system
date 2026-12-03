"""Fill the database with demo content: halls with seats, movies with genres, a week of screenings.

Run from backend/:  python -m app.seed
Safe to run again: existing halls, movies and screenings are skipped, not duplicated.
`python -m app.seed --relayout all` (or --relayout "Hall 3") only rebuilds the seats and type of
existing halls from the plans below (no movies or screenings are added), and only while no ticket
was ever sold for any of them.
`python -m app.seed --hall-types` only sets each existing hall's format (2D / 3D / IMAX) from the
plans below. Seats, tickets, movies and screenings stay as they are, so it is safe with sales.
Refuses to run when APP_ENV=production, unless --allow-production is passed
(a deliberate one-off, e.g. the demo seed before the final defence).
"""

import argparse
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, time, timedelta
from decimal import Decimal

from sqlalchemy import delete, exists, select
from sqlalchemy.orm import Session

from app.api.catalog import ALMATY
from app.config import get_settings
from app.db import get_engine
from app.models import Genre, Hall, Movie, Screening, Seat, Ticket

CLEANING = timedelta(minutes=15)
DAYS = 7


@dataclass(frozen=True)
class HallPlan:
    name: str
    hall_type: str
    rows: int
    seats_per_row: int
    aisles_after: tuple[int, ...]  # an empty grid column after each of these seat numbers
    vip_rows: tuple[int, ...]  # 1-based row indexes
    showtimes: tuple[time, ...]
    price: Decimal


# Every hall has the same seat map: 9 rows of 3 seats, aisle, 8 in the middle, aisle, 3.
# Their formats differ: Hall 1 is 2D, Hall 2 is 3D, Hall 3 is IMAX (#155).
IMAX_ROWS = 9
IMAX_SEATS = 14
IMAX_AISLES = (3, 11)
IMAX_VIP_ROWS = (5, 6)

HALLS = [
    HallPlan(
        "Hall 1",
        "2D",
        IMAX_ROWS,
        IMAX_SEATS,
        IMAX_AISLES,
        IMAX_VIP_ROWS,
        (time(10), time(13), time(16), time(19), time(22)),
        Decimal("2000.00"),
    ),
    HallPlan(
        "Hall 2",
        "3D",
        IMAX_ROWS,
        IMAX_SEATS,
        IMAX_AISLES,
        IMAX_VIP_ROWS,
        (time(11), time(14), time(17), time(20), time(23)),
        Decimal("2500.00"),
    ),
    HallPlan(
        "Hall 3",
        "IMAX",
        IMAX_ROWS,
        IMAX_SEATS,
        IMAX_AISLES,
        IMAX_VIP_ROWS,
        (time(12), time(15, 30), time(19), time(22, 30)),
        Decimal("3500.00"),
    ),
]

# (title, duration_min, min_age, release_year, genres, description)
MOVIES = [
    (
        "The Silent Coast",
        112,
        12,
        2025,
        ["Drama", "Mystery"],
        "A lighthouse keeper on the Caspian shore finds a message that should not exist.",
    ),
    (
        "Steppe Riders",
        128,
        12,
        2026,
        ["Adventure", "History"],
        "Three messengers race across the steppe to stop a war nobody wants.",
    ),
    (
        "Orbit Nine",
        141,
        12,
        2026,
        ["Sci-Fi", "Thriller"],
        "The crew of a cargo station realises their rescue ship is not coming.",
    ),
    (
        "Grandma's Kitchen",
        95,
        0,
        2025,
        ["Comedy", "Family"],
        "A chaotic family reunion, one recipe and a cooking contest that goes very wrong.",
    ),
    (
        "Night Shift",
        104,
        16,
        2026,
        ["Crime", "Thriller"],
        "An Almaty taxi driver picks up a passenger who knows too much.",
    ),
    (
        "Little Snow Leopard",
        88,
        0,
        2025,
        ["Animation", "Family"],
        "A young snow leopard leaves the mountains to find her lost brother.",
    ),
    (
        "Paper Hearts",
        117,
        12,
        2026,
        ["Romance", "Drama"],
        "Two translators fall in love through the books they disagree about.",
    ),
    (
        "Last Train to Turkestan",
        133,
        16,
        2025,
        ["Drama", "History"],
        "1941: a railway engineer must decide who gets the last seats on the train.",
    ),
]


OLD_POSTER_PREFIX = "https://picsum.photos/seed/"


def _poster(title: str) -> str:
    slug = "-".join(title.lower().replace("'", "").split())
    return f"/posters/{slug}.svg"


def _seat_grid(hall: Hall, plan: HallPlan) -> list[Seat]:
    seats = []
    for r in range(1, plan.rows + 1):
        label = chr(ord("A") + r - 1)
        for n in range(1, plan.seats_per_row + 1):
            col = n + sum(1 for a in plan.aisles_after if n > a)  # one empty column per aisle
            if r == 1 and n in (1, plan.seats_per_row):
                seat_type = "wheelchair"
            elif r in plan.vip_rows:
                seat_type = "vip"
            else:
                seat_type = "standard"
            seats.append(
                Seat(
                    hall_id=hall.hall_id,
                    row_label=label,
                    seat_number=n,
                    seat_type=seat_type,
                    grid_row=r,
                    grid_col=col,
                )
            )
    return seats


class RelayoutRefused(Exception):
    pass


def relayout(db: Session, hall_name: str) -> int:
    """Rebuild an existing hall's seats from its plan. Returns the new number of seats.

    Refused when the hall isn't in HALLS or doesn't exist yet, or when any ticket was ever sold
    for its seats (tickets point to seats, and history must not change).
    """
    plan = next((p for p in HALLS if p.name == hall_name), None)
    hall = db.scalar(select(Hall).where(Hall.name == hall_name))
    if plan is None or hall is None:
        raise RelayoutRefused(f"No hall {hall_name!r} in the plan and the database")
    sold = db.scalar(
        select(exists().where(Ticket.seat_id == Seat.seat_id, Seat.hall_id == hall.hall_id))
    )
    if sold:
        raise RelayoutRefused(f"{hall_name} already has tickets; its seats can't change")
    db.execute(delete(Seat).where(Seat.hall_id == hall.hall_id))
    hall.hall_type = plan.hall_type
    seats = _seat_grid(hall, plan)
    db.add_all(seats)
    db.flush()
    return len(seats)


def sync_hall_types(db: Session) -> list[str]:
    """Set each existing hall's format from its plan; returns "Hall 1: IMAX -> 2D" for each change.

    Only `hall.hall_type` changes: seats, tickets and screenings stay, so this is safe with sales.
    """
    changed = []
    for plan in HALLS:
        hall = db.scalar(select(Hall).where(Hall.name == plan.name))
        if hall is not None and hall.hall_type != plan.hall_type:
            changed.append(f"{plan.name}: {hall.hall_type} -> {plan.hall_type}")
            hall.hall_type = plan.hall_type
    db.flush()
    return changed


def seed(db: Session) -> dict[str, int]:
    added = {"halls": 0, "seats": 0, "movies": 0, "screenings": 0}

    genres = {g.name: g for g in db.scalars(select(Genre))}
    movies = {m.title: m for m in db.scalars(select(Movie))}
    for title, duration, age, year, genre_names, description in MOVIES:
        if title in movies:
            # Move the old placeholder posters to the local files; keep a poster a manager set.
            if (movies[title].poster_url or "").startswith(OLD_POSTER_PREFIX):
                movies[title].poster_url = _poster(title)
            continue
        for name in genre_names:
            genres.setdefault(name, Genre(name=name))
        movie = Movie(
            title=title,
            duration_min=duration,
            min_age=age,
            release_year=year,
            description=description,
            poster_url=_poster(title),
            genres=[genres[n] for n in genre_names],
        )
        db.add(movie)
        movies[title] = movie
        added["movies"] += 1
    db.flush()

    sync_hall_types(db)  # halls seeded before #155 were all IMAX
    halls = {h.name: h for h in db.scalars(select(Hall))}
    for plan in HALLS:
        if plan.name in halls:
            continue
        hall = Hall(name=plan.name, hall_type=plan.hall_type)
        db.add(hall)
        db.flush()
        seats = _seat_grid(hall, plan)
        db.add_all(seats)
        halls[plan.name] = hall
        added["halls"] += 1
        added["seats"] += len(seats)
    db.flush()

    lineup = [movies[m[0]] for m in MOVIES]
    today = datetime.now(ALMATY).date()
    for h, plan in enumerate(HALLS):
        hall = halls[plan.name]
        booked = [
            (s, e)
            for s, e in db.execute(
                select(Screening.start_time, Screening.end_time).where(
                    Screening.hall_id == hall.hall_id
                )
            )
        ]
        for day in range(DAYS):
            for i, showtime in enumerate(plan.showtimes):
                start = datetime.combine(today + timedelta(days=day), showtime, ALMATY)
                movie = lineup[(h * 3 + day + i) % len(lineup)]
                end = start + timedelta(minutes=movie.duration_min) + CLEANING
                if any(start < b_end and b_start < end for b_start, b_end in booked):
                    continue  # already seeded, or would overlap an existing show
                db.add(
                    Screening(
                        movie_id=movie.movie_id,
                        hall_id=hall.hall_id,
                        start_time=start,
                        end_time=end,
                        base_price=plan.price,
                    )
                )
                booked.append((start, end))
                added["screenings"] += 1
    db.flush()
    return added


def main(argv: Sequence[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="python -m app.seed", description=__doc__)
    parser.add_argument(
        "--allow-production",
        action="store_true",
        help="seed even when APP_ENV=production (one-off demo seed)",
    )
    parser.add_argument(
        "--relayout",
        metavar="HALL",
        action="append",
        default=[],
        help='only rebuild existing halls from their plans (no tickets sold); repeat, or "all"',
    )
    parser.add_argument(
        "--hall-types",
        action="store_true",
        help="only set the existing halls' formats (2D / 3D / IMAX) from the plans",
    )
    args = parser.parse_args(argv)
    if get_settings().app_env == "production":
        if not args.allow_production:
            raise SystemExit(
                "Refusing to seed: APP_ENV=production. "
                "Pass --allow-production to seed production on purpose."
            )
        print("WARNING: seeding the PRODUCTION database (--allow-production).")
    with Session(get_engine()) as db, db.begin():
        if args.hall_types:
            changed = sync_hall_types(db)
            print("; ".join(changed) if changed else "Every hall already has its format")
            return
        names = [p.name for p in HALLS] if "all" in args.relayout else args.relayout
        refused = []
        for name in names:
            try:
                print(f"{name}: rebuilt with {relayout(db, name)} seats")
            except RelayoutRefused as exc:
                refused.append(str(exc))
        if refused:
            # Nothing is saved (the transaction rolls back), so a half-done relayout can't happen.
            raise SystemExit("Nothing changed. " + " ".join(refused))
        if names:
            return  # a relayout only touches the halls, never the schedule
        added = seed(db)
    print("Added " + ", ".join(f"{n} {k}" for k, n in added.items()))


if __name__ == "__main__":
    main()
