"""add saved_card table

saved_card: display metadata for a customer's linked bank cards (no PAN or CVC).
docs/schema-decisions.md §2 SAVED_CARD.

Revision ID: 0011
Revises: 0010
Create Date: 2026-12-02
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute(
        """
        CREATE TABLE saved_card (
            card_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            customer_id bigint NOT NULL REFERENCES customer(customer_id) ON DELETE CASCADE,
            brand text NOT NULL CHECK (
                brand IN ('visa','mastercard','amex','mir','unionpay','unknown')
            ),
            last4 char(4) NOT NULL CHECK (last4 ~ '^[0-9]{4}$'),
            cardholder_name varchar(100) NOT NULL,
            exp_month smallint NOT NULL CHECK (exp_month BETWEEN 1 AND 12),
            exp_year smallint NOT NULL CHECK (exp_year BETWEEN 2000 AND 2199),
            is_default boolean NOT NULL DEFAULT false,
            created_at timestamptz NOT NULL DEFAULT now(),
            CONSTRAINT saved_card_unique_card UNIQUE (
                customer_id, brand, last4, exp_month, exp_year
            )
        )
        """
    )
    op.execute(
        "CREATE UNIQUE INDEX saved_card_one_default "
        "ON saved_card (customer_id) WHERE is_default = true"
    )
    op.execute("CREATE INDEX saved_card_customer_idx ON saved_card (customer_id)")
    op.execute("ALTER TABLE saved_card ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.execute("DROP TABLE saved_card")
