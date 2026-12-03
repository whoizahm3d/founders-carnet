"""Add startup and talent salary, work mode, and employment type columns."""

import sqlalchemy as sa

from alembic import op

revision = "0025"
down_revision = "0024"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("startups") as batch_op:
        batch_op.add_column(
            sa.Column("offered_salary_min", sa.Numeric(14, 2), nullable=True)
        )
        batch_op.add_column(
            sa.Column("offered_salary_max", sa.Numeric(14, 2), nullable=True)
        )
        batch_op.add_column(
            sa.Column("work_mode", sa.String(length=20), nullable=True)
        )
        batch_op.create_check_constraint(
            "ck_startups_offered_salary_min",
            "offered_salary_min IS NULL OR offered_salary_min >= 0",
        )
        batch_op.create_check_constraint(
            "ck_startups_offered_salary_max",
            "offered_salary_max IS NULL OR offered_salary_max >= 0",
        )
        batch_op.create_check_constraint(
            "ck_startups_offered_salary_range",
            (
                "offered_salary_min IS NULL OR offered_salary_max IS NULL "
                "OR offered_salary_max >= offered_salary_min"
            ),
        )
        batch_op.create_check_constraint(
            "ck_startups_work_mode",
            "work_mode IS NULL OR work_mode IN ('onsite', 'hybrid', 'remote')",
        )

    with op.batch_alter_table("talent_profiles") as batch_op:
        batch_op.add_column(
            sa.Column("expected_salary_min", sa.Numeric(14, 2), nullable=True)
        )
        batch_op.add_column(
            sa.Column("expected_salary_max", sa.Numeric(14, 2), nullable=True)
        )
        batch_op.add_column(
            sa.Column("preferred_work_mode", sa.String(length=20), nullable=True)
        )
        batch_op.add_column(
            sa.Column("employment_type", sa.String(length=20), nullable=True)
        )
        batch_op.create_check_constraint(
            "ck_talent_profiles_expected_salary_min",
            "expected_salary_min IS NULL OR expected_salary_min >= 0",
        )
        batch_op.create_check_constraint(
            "ck_talent_profiles_expected_salary_max",
            "expected_salary_max IS NULL OR expected_salary_max >= 0",
        )
        batch_op.create_check_constraint(
            "ck_talent_profiles_expected_salary_range",
            (
                "expected_salary_min IS NULL OR expected_salary_max IS NULL "
                "OR expected_salary_max >= expected_salary_min"
            ),
        )
        batch_op.create_check_constraint(
            "ck_talent_profiles_preferred_work_mode",
            (
                "preferred_work_mode IS NULL OR "
                "preferred_work_mode IN ('onsite', 'hybrid', 'remote')"
            ),
        )
        batch_op.create_check_constraint(
            "ck_talent_profiles_employment_type",
            (
                "employment_type IS NULL OR "
                "employment_type IN ('full_time', 'part_time', 'internship')"
            ),
        )


def downgrade() -> None:
    with op.batch_alter_table("talent_profiles") as batch_op:
        batch_op.drop_constraint(
            "ck_talent_profiles_employment_type", type_="check"
        )
        batch_op.drop_constraint(
            "ck_talent_profiles_preferred_work_mode", type_="check"
        )
        batch_op.drop_constraint(
            "ck_talent_profiles_expected_salary_range", type_="check"
        )
        batch_op.drop_constraint(
            "ck_talent_profiles_expected_salary_max", type_="check"
        )
        batch_op.drop_constraint(
            "ck_talent_profiles_expected_salary_min", type_="check"
        )
        batch_op.drop_column("employment_type")
        batch_op.drop_column("preferred_work_mode")
        batch_op.drop_column("expected_salary_max")
        batch_op.drop_column("expected_salary_min")

    with op.batch_alter_table("startups") as batch_op:
        batch_op.drop_constraint("ck_startups_work_mode", type_="check")
        batch_op.drop_constraint(
            "ck_startups_offered_salary_range", type_="check"
        )
        batch_op.drop_constraint(
            "ck_startups_offered_salary_max", type_="check"
        )
        batch_op.drop_constraint(
            "ck_startups_offered_salary_min", type_="check"
        )
        batch_op.drop_column("work_mode")
        batch_op.drop_column("offered_salary_max")
        batch_op.drop_column("offered_salary_min")
