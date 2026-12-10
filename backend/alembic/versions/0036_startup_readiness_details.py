"""Add optional startup readiness detail fields."""

import sqlalchemy as sa

from alembic import op

revision = "0036"
down_revision = "0035"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("startups") as batch_op:
        batch_op.add_column(sa.Column("problem", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("target_users", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("solution", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("market", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("competitors", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("team_summary", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("growth_plan", sa.Text(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("startups") as batch_op:
        batch_op.drop_column("growth_plan")
        batch_op.drop_column("team_summary")
        batch_op.drop_column("competitors")
        batch_op.drop_column("market")
        batch_op.drop_column("solution")
        batch_op.drop_column("target_users")
        batch_op.drop_column("problem")
