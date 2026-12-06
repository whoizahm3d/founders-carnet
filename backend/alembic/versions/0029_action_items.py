"""Add action_items table for founder session action plans."""

import sqlalchemy as sa

from alembic import op

revision = "0029"
down_revision = "0028"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "action_items",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "startup_id",
            sa.Integer(),
            sa.ForeignKey("startups.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "session_id",
            sa.Integer(),
            sa.ForeignKey("pitch_sessions.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("text", sa.String(length=500), nullable=False),
        sa.Column(
            "status",
            sa.String(length=10),
            nullable=False,
            server_default=sa.text("'todo'"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("completed_at", sa.DateTime(), nullable=True),
        sa.CheckConstraint("status IN ('todo', 'done')", name="ck_action_items_status"),
    )
    op.create_index(
        "ix_action_items_user_created", "action_items", ["user_id", "created_at"]
    )
    op.create_index("ix_action_items_session_id", "action_items", ["session_id"])


def downgrade() -> None:
    op.drop_index("ix_action_items_session_id", table_name="action_items")
    op.drop_index("ix_action_items_user_created", table_name="action_items")
    op.drop_table("action_items")
