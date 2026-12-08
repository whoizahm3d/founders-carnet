"""Add screening_questions to job_listings and richer application fields to job_applications."""

import sqlalchemy as sa

from alembic import op

revision = "0032"
down_revision = "0031"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "job_listings",
        sa.Column("screening_questions", sa.JSON(), nullable=True),
    )
    with op.batch_alter_table("job_applications") as batch_op:
        batch_op.add_column(sa.Column("phone", sa.String(length=32), nullable=True))
        batch_op.add_column(
            sa.Column(
                "share_contact",
                sa.Boolean(),
                nullable=False,
                server_default=sa.false(),
            )
        )
        batch_op.add_column(
            sa.Column("resume_optimization_id", sa.Integer(), nullable=True)
        )
        batch_op.add_column(sa.Column("answers", sa.JSON(), nullable=True))
        batch_op.add_column(sa.Column("profile_snapshot", sa.JSON(), nullable=True))
        batch_op.create_foreign_key(
            "fk_job_applications_resume_optimization_id",
            "resume_optimizations",
            ["resume_optimization_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    with op.batch_alter_table("job_applications") as batch_op:
        batch_op.drop_constraint(
            "fk_job_applications_resume_optimization_id", type_="foreignkey"
        )
        batch_op.drop_column("profile_snapshot")
        batch_op.drop_column("answers")
        batch_op.drop_column("resume_optimization_id")
        batch_op.drop_column("share_contact")
        batch_op.drop_column("phone")
    op.drop_column("job_listings", "screening_questions")
