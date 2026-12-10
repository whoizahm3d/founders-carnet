"""Add optional startup investor and funding fields."""

import sqlalchemy as sa

from alembic import op

revision = "0035"
down_revision = "0034"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("startups") as batch_op:
        batch_op.add_column(
            sa.Column("investors_approached", sa.Integer(), nullable=True)
        )
        batch_op.add_column(
            sa.Column("funding_raised", sa.Numeric(14, 2), nullable=True)
        )
        batch_op.create_check_constraint(
            "ck_startups_investors_approached",
            "investors_approached IS NULL OR investors_approached >= 0",
        )
        batch_op.create_check_constraint(
            "ck_startups_funding_raised",
            "funding_raised IS NULL OR funding_raised >= 0",
        )


def downgrade() -> None:
    with op.batch_alter_table("startups") as batch_op:
        batch_op.drop_constraint("ck_startups_funding_raised", type_="check")
        batch_op.drop_constraint("ck_startups_investors_approached", type_="check")
        batch_op.drop_column("funding_raised")
        batch_op.drop_column("investors_approached")
