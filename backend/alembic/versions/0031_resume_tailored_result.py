"""Add job_description and tailored_result columns to resume_optimizations."""

import sqlalchemy as sa

from alembic import op

revision = "0031"
down_revision = "0030"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "resume_optimizations",
        sa.Column("job_description", sa.Text(), nullable=True),
    )
    op.add_column(
        "resume_optimizations",
        sa.Column("tailored_result", sa.JSON(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("resume_optimizations", "tailored_result")
    op.drop_column("resume_optimizations", "job_description")
