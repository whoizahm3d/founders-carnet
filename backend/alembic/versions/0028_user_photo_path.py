"""Add photo_path column to users table for profile photo uploads."""

import sqlalchemy as sa

from alembic import op

revision = "0028"
down_revision = "0027"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("photo_path", sa.String(length=255), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "photo_path")
