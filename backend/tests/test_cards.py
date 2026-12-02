"""/api/me/cards and saved-card checkout checks."""

import uuid
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.auth import CurrentUser, get_current_user
from app.main import app
from app.models import (
    Booking,
    Customer,
    Hall,
    Movie,
    SavedCard,
    Screening,
    Seat,
    Ticket,
    TicketType,
)


@pytest.fixture
def login(db: Session) -> Callable[..., CurrentUser]:
    """Create a Supabase login (auth.users row) and optionally a Customer row."""

    def _login(email: str = "cards@test.kz", *, with_customer: bool = True) -> CurrentUser:
        user = CurrentUser(id=uuid.uuid4(), email=email)
        db.execute(
            text("INSERT INTO auth.users (id, email) VALUES (:id, :email)"),
            {"id": user.id, "email": email},
        )
        if with_customer:
            db.add(Customer(auth_user_id=user.id, full_name="Card User", email=email))
            db.flush()
        app.dependency_overrides[get_current_user] = lambda: user
        return user

    return _login


def _future_ym() -> tuple[int, int]:
    future = datetime.now(UTC) + timedelta(days=400)
    return future.month, future.year


def _card_payload(last4: str = "4242", brand: str = "visa") -> dict:
    exp_month, exp_year = _future_ym()
    return {
        "brand": brand,
        "last4": last4,
        "cardholder_name": "ALDIYAR YESKENOV",
        "exp_month": exp_month,
        "exp_year": exp_year,
    }


def test_list_cards_requires_auth(client: TestClient):
    assert client.get("/api/me/cards").status_code == 401


def test_list_cards_empty_without_customer(client: TestClient, login):
    login(with_customer=False)
    res = client.get("/api/me/cards")
    assert res.status_code == 200
    assert res.json() == []


def test_add_card_without_customer_is_400(client: TestClient, login):
    login(with_customer=False)
    res = client.post("/api/me/cards", json=_card_payload())
    assert res.status_code == 400


def test_first_card_becomes_main_and_second_does_not(client: TestClient, login):
    login()
    first = client.post("/api/me/cards", json=_card_payload("4242", "visa"))
    assert first.status_code == 201
    assert first.json()["is_default"] is True
    assert first.json()["is_expired"] is False

    second = client.post("/api/me/cards", json=_card_payload("5555", "mastercard"))
    assert second.status_code == 201
    assert second.json()["is_default"] is False

    listed = client.get("/api/me/cards")
    assert listed.status_code == 200
    assert [c["last4"] for c in listed.json()] == ["4242", "5555"]


def test_duplicate_card_is_409(client: TestClient, login):
    login()
    payload = _card_payload("4242", "visa")
    assert client.post("/api/me/cards", json=payload).status_code == 201
    dup = client.post("/api/me/cards", json=payload)
    assert dup.status_code == 409


def test_expired_card_is_400(client: TestClient, login):
    login()
    payload = _card_payload("4242", "visa")
    payload["exp_month"] = 1
    payload["exp_year"] = 2020
    res = client.post("/api/me/cards", json=payload)
    assert res.status_code == 400


def test_max_saved_cards_is_400(client: TestClient, login):
    login()
    for i in range(10):
        res = client.post("/api/me/cards", json=_card_payload(f"100{i}", "visa"))
        assert res.status_code == 201
    eleventh = client.post("/api/me/cards", json=_card_payload("9999", "visa"))
    assert eleventh.status_code == 400


def test_set_main_and_delete_main_lifecycle(client: TestClient, login):
    login()
    c1 = client.post("/api/me/cards", json=_card_payload("4242", "visa")).json()
    c2 = client.post("/api/me/cards", json=_card_payload("5555", "mastercard")).json()

    switched = client.patch(f"/api/me/cards/{c2['card_id']}")
    assert switched.status_code == 200
    assert switched.json()["is_default"] is True

    cards = client.get("/api/me/cards").json()
    by_id = {c["card_id"]: c for c in cards}
    assert by_id[c1["card_id"]]["is_default"] is False
    assert by_id[c2["card_id"]]["is_default"] is True

    # Deleting Main leaves remaining cards with no Main
    deleted = client.delete(f"/api/me/cards/{c2['card_id']}")
    assert deleted.status_code == 204
    remaining = client.get("/api/me/cards").json()
    assert len(remaining) == 1
    assert remaining[0]["card_id"] == c1["card_id"]
    assert remaining[0]["is_default"] is False


def test_cannot_modify_another_customers_card(client: TestClient, login):
    login("owner@test.kz")
    card = client.post("/api/me/cards", json=_card_payload("4242", "visa")).json()

    login("other@test.kz")
    assert client.patch(f"/api/me/cards/{card['card_id']}").status_code == 404
    assert client.delete(f"/api/me/cards/{card['card_id']}").status_code == 404


def test_pay_with_saved_card_checks_ownership_and_expiry(client: TestClient, login, db: Session):
    owner = login("payer@test.kz")
    customer = db.query(Customer).filter(Customer.auth_user_id == owner.id).one()

    hall = Hall(name=f"Hall-{uuid.uuid4().hex[:6]}", hall_type="2D")
    movie = Movie(title="Test Film", duration_min=120, min_age=0)
    db.add_all([hall, movie])
    db.flush()

    seat = Seat(
        hall_id=hall.hall_id,
        row_label="A",
        seat_number=1,
        seat_type="standard",
        grid_row=1,
        grid_col=1,
    )
    screening = Screening(
        movie_id=movie.movie_id,
        hall_id=hall.hall_id,
        start_time=datetime.now(UTC) + timedelta(days=1),
        end_time=datetime.now(UTC) + timedelta(days=1, hours=2),
        base_price=Decimal("2000.00"),
    )
    ticket_type = db.query(TicketType).filter(TicketType.name == "adult").one()
    db.add_all([seat, screening])
    db.flush()

    booking = Booking(
        customer_id=customer.customer_id,
        status="pending",
        hold_expires_at=datetime.now(UTC) + timedelta(minutes=10),
    )
    db.add(booking)
    db.flush()
    db.add(
        Ticket(
            booking_id=booking.booking_id,
            screening_id=screening.screening_id,
            seat_id=seat.seat_id,
            ticket_type_id=ticket_type.ticket_type_id,
            price=Decimal("2000.00"),
        )
    )

    exp_month, exp_year = _future_ym()
    valid_card = SavedCard(
        customer_id=customer.customer_id,
        brand="visa",
        last4="4242",
        cardholder_name="PAYER",
        exp_month=exp_month,
        exp_year=exp_year,
        is_default=True,
    )
    expired_card = SavedCard(
        customer_id=customer.customer_id,
        brand="visa",
        last4="1111",
        cardholder_name="PAYER",
        exp_month=1,
        exp_year=2020,
        is_default=False,
    )
    db.add_all([valid_card, expired_card])
    db.flush()

    # Kaspi with saved_card_id -> 400
    res_kaspi = client.post(
        f"/api/bookings/{booking.booking_id}/pay",
        json={"method": "kaspi", "saved_card_id": valid_card.card_id},
    )
    assert res_kaspi.status_code == 400

    # Expired saved card -> 400
    res_exp = client.post(
        f"/api/bookings/{booking.booking_id}/pay",
        json={"method": "card", "saved_card_id": expired_card.card_id},
    )
    assert res_exp.status_code == 400

    # Non-existent / other user's saved card -> 404
    res_missing = client.post(
        f"/api/bookings/{booking.booking_id}/pay",
        json={"method": "card", "saved_card_id": 999_999_999},
    )
    assert res_missing.status_code == 404

    # Valid saved card -> 200 paid
    res_ok = client.post(
        f"/api/bookings/{booking.booking_id}/pay",
        json={"method": "card", "saved_card_id": valid_card.card_id},
    )
    assert res_ok.status_code == 200
    assert res_ok.json()["status"] == "paid"
