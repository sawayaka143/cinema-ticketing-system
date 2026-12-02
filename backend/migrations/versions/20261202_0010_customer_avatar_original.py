"""add avatar_original_url to customer

customer.avatar_original_url: optional Supabase Storage URL of the original
uploaded image so customers can re-crop their avatar later.
docs/schema-decisions.md §2 CUSTOMER.

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-02
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("ALTER TABLE customer ADD COLUMN avatar_original_url text")


def downgrade() -> None:
    op.execute("ALTER TABLE customer DROP COLUMN avatar_original_url")
