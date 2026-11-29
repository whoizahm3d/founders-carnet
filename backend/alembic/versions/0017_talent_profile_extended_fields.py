"""Add headline, linkedin_url, portfolio_url, experience, education to talent_profiles."""

import sqlalchemy as sa

from alembic import op

revision = "0017"
down_revision = "0016"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("talent_profiles") as batch:
        batch.add_column(
            sa.Column("headline", sa.String(length=150), nullable=True)
        )
        batch.add_column(
            sa.Column("linkedin_url", sa.String(length=2048), nullable=True)
        )
        batch.add_column(
            sa.Column("portfolio_url", sa.String(length=2048), nullable=True)
        )
        batch.add_column(
            sa.Column(
                "experience",
                sa.JSON(),
                nullable=False,
                server_default=sa.text("'[]'"),
            )
        )
        batch.add_column(
            sa.Column(
                "education",
                sa.JSON(),
                nullable=False,
                server_default=sa.text("'[]'"),
            )
        )


def downgrade() -> None:
    with op.batch_alter_table("talent_profiles") as batch:
        batch.drop_column("education")
        batch.drop_column("experience")
        batch.drop_column("portfolio_url")
        batch.drop_column("linkedin_url")
        batch.drop_column("headline")
