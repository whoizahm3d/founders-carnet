"""Repair compliance chunk citation metadata for databases at revision 0015."""

import sqlalchemy as sa

from alembic import op


revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add metadata required by the compliance retrieval and citation layers."""
    columns = {
        column["name"]
        for column in sa.inspect(op.get_bind()).get_columns("compliance_chunks")
    }
    if "heading_path" not in columns:
        op.add_column(
            "compliance_chunks", sa.Column("heading_path", sa.JSON(), nullable=True)
        )
    if "effective_date" not in columns:
        op.add_column(
            "compliance_chunks", sa.Column("effective_date", sa.String(length=32))
        )
    if "corpus_version" not in columns:
        op.add_column(
            "compliance_chunks", sa.Column("corpus_version", sa.String(length=64))
        )
    op.execute(
        "UPDATE compliance_chunks SET heading_path = '[]' WHERE heading_path IS NULL"
    )
    with op.batch_alter_table("compliance_chunks") as batch_op:
        batch_op.alter_column("heading_path", existing_type=sa.JSON(), nullable=False)


def downgrade() -> None:
    """Leave metadata removal to the original 0013 migration."""
