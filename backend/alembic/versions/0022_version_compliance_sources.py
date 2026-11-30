"""Retain historical compliance source versions without serving stale chunks."""

import sqlalchemy as sa

from alembic import op

revision = "0022"
down_revision = "0021"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    unique_constraints = sa.inspect(bind).get_unique_constraints(
        "compliance_documents"
    )
    filename_constraint = next(
        (
            constraint
            for constraint in unique_constraints
            if constraint["column_names"] == ["file_name"]
        ),
        None,
    )
    if filename_constraint is None:
        raise RuntimeError("Expected unique compliance document filename constraint")

    if bind.dialect.name == "sqlite":
        with op.batch_alter_table(
            "compliance_documents",
            recreate="always",
            naming_convention={"uq": "uq_%(table_name)s_%(column_0_name)s"},
        ) as batch_op:
            batch_op.drop_constraint(
                filename_constraint["name"] or "uq_compliance_documents_file_name",
                type_="unique",
            )
            batch_op.create_unique_constraint(
                "uq_compliance_documents_file_hash",
                ["file_name", "content_sha256"],
            )
    else:
        op.drop_constraint(
            filename_constraint["name"],
            "compliance_documents",
            type_="unique",
        )
        op.create_unique_constraint(
            "uq_compliance_documents_file_hash",
            "compliance_documents",
            ["file_name", "content_sha256"],
        )

    op.create_index(
        "uq_compliance_documents_active_file",
        "compliance_documents",
        ["file_name"],
        unique=True,
        postgresql_where=sa.text("is_active IS TRUE"),
        sqlite_where=sa.text("is_active IS TRUE"),
    )


def downgrade() -> None:
    bind = op.get_bind()
    duplicate = bind.execute(
        sa.text(
            "SELECT file_name FROM compliance_documents "
            "GROUP BY file_name HAVING COUNT(*) > 1 LIMIT 1"
        )
    ).first()
    if duplicate is not None:
        raise RuntimeError(
            "Cannot downgrade while historical compliance source versions exist"
        )

    op.drop_index(
        "uq_compliance_documents_active_file",
        table_name="compliance_documents",
    )
    if bind.dialect.name == "sqlite":
        with op.batch_alter_table(
            "compliance_documents",
            recreate="always",
            naming_convention={"uq": "uq_%(table_name)s_%(column_0_name)s"},
        ) as batch_op:
            batch_op.drop_constraint(
                "uq_compliance_documents_file_hash", type_="unique"
            )
            batch_op.create_unique_constraint(
                "uq_compliance_documents_file_name", ["file_name"]
            )
    else:
        op.drop_constraint(
            "uq_compliance_documents_file_hash",
            "compliance_documents",
            type_="unique",
        )
        op.create_unique_constraint(
            "compliance_documents_file_name_key",
            "compliance_documents",
            ["file_name"],
        )
