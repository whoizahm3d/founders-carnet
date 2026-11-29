"""Allow founders to mark job applications as accepted (FR-25)."""

import sqlalchemy as sa

from alembic import op


revision = "0018"
down_revision = "0017"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("job_applications") as batch_op:
        batch_op.drop_constraint("ck_job_applications_status", type_="check")
        batch_op.create_check_constraint(
            "ck_job_applications_status",
            "status IN ('submitted', 'reviewing', 'shortlisted', 'accepted', 'rejected', 'withdrawn')",
        )


def downgrade() -> None:
    with op.batch_alter_table("job_applications") as batch_op:
        batch_op.drop_constraint("ck_job_applications_status", type_="check")
        batch_op.create_check_constraint(
            "ck_job_applications_status",
            "status IN ('submitted', 'reviewing', 'shortlisted', 'rejected', 'withdrawn')",
        )
