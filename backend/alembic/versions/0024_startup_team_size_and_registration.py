"""Add team_size and is_registered to startups."""

import sqlalchemy as sa

from alembic import op

revision = "0024"
down_revision = "0023"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("startups") as batch_op:
        batch_op.add_column(
            sa.Column(
                "team_size",
                sa.Integer(),
                nullable=False,
                server_default=sa.text("1"),
            )
        )
        batch_op.add_column(
            sa.Column(
                "is_registered",
                sa.Boolean(),
                nullable=False,
                server_default=sa.false(),
            )
        )
        batch_op.create_check_constraint(
            "ck_startups_team_size",
            "team_size >= 1 AND team_size <= 200",
        )


def downgrade() -> None:
    with op.batch_alter_table("startups") as batch_op:
        batch_op.drop_constraint("ck_startups_team_size", type_="check")
        batch_op.drop_column("is_registered")
        batch_op.drop_column("team_size")
