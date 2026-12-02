"""Customer saved bank cards (display metadata only; never PAN or CVC)."""

from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import CurrentUser, CurrentUserDep
from app.db import get_session
from app.models import Customer, SavedCard

router = APIRouter(tags=["cards"])

SessionDep = Annotated[Session, Depends(get_session)]

MAX_SAVED_CARDS = 10
CardBrand = Literal["visa", "mastercard", "amex", "mir", "unionpay", "unknown"]


class SavedCardOut(BaseModel):
    card_id: int
    brand: CardBrand
    last4: str
    cardholder_name: str
    exp_month: int
    exp_year: int
    is_default: bool
    is_expired: bool
    created_at: datetime


class SavedCardCreate(BaseModel):
    brand: CardBrand
    last4: str = Field(pattern=r"^\d{4}$", description="Last 4 digits of the card number")
    cardholder_name: str = Field(min_length=2, max_length=100)
    exp_month: int = Field(ge=1, le=12)
    exp_year: int = Field(ge=2000, le=2199)


def is_card_expired(exp_month: int, exp_year: int, now: datetime | None = None) -> bool:
    """True when the card's expiry month is strictly before the current UTC month."""
    ref = now or datetime.now(UTC)
    return (exp_year, exp_month) < (ref.year, ref.month)


def _card_out(card: SavedCard) -> SavedCardOut:
    return SavedCardOut(
        card_id=card.card_id,
        brand=card.brand,  # type: ignore[arg-type]
        last4=card.last4,
        cardholder_name=card.cardholder_name,
        exp_month=card.exp_month,
        exp_year=card.exp_year,
        is_default=card.is_default,
        is_expired=is_card_expired(card.exp_month, card.exp_year),
        created_at=card.created_at,
    )


def _require_customer(db: Session, user: CurrentUser) -> Customer:
    customer = db.scalar(select(Customer).where(Customer.auth_user_id == user.id))
    if customer is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Create a customer profile first")
    return customer


def _own_card(db: Session, customer_id: int, card_id: int) -> SavedCard:
    card = db.scalar(
        select(SavedCard).where(
            SavedCard.card_id == card_id,
            SavedCard.customer_id == customer_id,
        )
    )
    if card is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Saved card not found")
    return card


@router.get("/me/cards", response_model=list[SavedCardOut])
def list_my_cards(user: CurrentUserDep, db: SessionDep) -> list[SavedCardOut]:
    """List the logged-in customer's saved cards (Main card first)."""
    customer = db.scalar(select(Customer).where(Customer.auth_user_id == user.id))
    if customer is None:
        return []
    cards = db.scalars(
        select(SavedCard)
        .where(SavedCard.customer_id == customer.customer_id)
        .order_by(SavedCard.is_default.desc(), SavedCard.created_at.asc(), SavedCard.card_id.asc())
    ).all()
    return [_card_out(card) for card in cards]


@router.post("/me/cards", response_model=SavedCardOut, status_code=status.HTTP_201_CREATED)
def add_my_card(body: SavedCardCreate, user: CurrentUserDep, db: SessionDep) -> SavedCardOut:
    """Link a new saved card. The customer's first card becomes Main automatically."""
    customer = _require_customer(db, user)
    holder = body.cardholder_name.strip().upper()
    if len(holder) < 2:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cardholder name is required")
    if is_card_expired(body.exp_month, body.exp_year):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Card is expired")

    count = (
        db.scalar(
            select(func.count())
            .select_from(SavedCard)
            .where(SavedCard.customer_id == customer.customer_id)
        )
        or 0
    )
    if count >= MAX_SAVED_CARDS:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"You can save at most {MAX_SAVED_CARDS} cards",
        )

    card = SavedCard(
        customer_id=customer.customer_id,
        brand=body.brand,
        last4=body.last4,
        cardholder_name=holder,
        exp_month=body.exp_month,
        exp_year=body.exp_year,
        is_default=(count == 0),
    )
    db.add(card)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "This card is already saved") from exc
    db.refresh(card)
    return _card_out(card)


@router.patch("/me/cards/{card_id}", response_model=SavedCardOut)
def set_default_card(card_id: int, user: CurrentUserDep, db: SessionDep) -> SavedCardOut:
    """Mark one of the customer's saved cards as Main (default)."""
    customer = _require_customer(db, user)
    card = _own_card(db, customer.customer_id, card_id)
    if not card.is_default:
        db.execute(
            update(SavedCard)
            .where(SavedCard.customer_id == customer.customer_id, SavedCard.is_default.is_(True))
            .values(is_default=False)
        )
        db.flush()
        card.is_default = True
        db.commit()
        db.refresh(card)
    return _card_out(card)


@router.delete("/me/cards/{card_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_my_card(card_id: int, user: CurrentUserDep, db: SessionDep) -> Response:
    """Remove a saved card. Deleting Main leaves remaining cards without a Main."""
    customer = _require_customer(db, user)
    card = _own_card(db, customer.customer_id, card_id)
    db.delete(card)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
