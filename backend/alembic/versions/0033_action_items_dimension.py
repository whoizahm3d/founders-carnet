"""Add nullable dimension column to action_items."""

import sqlalchemy as sa

from alembic import op

revision = "0033"
down_revision = "0032"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "action_items",
        sa.Column("dimension", sa.String(length=40), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("action_items", "dimension")
