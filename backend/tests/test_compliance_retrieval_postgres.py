"""PostgreSQL dense retrieval parity for FR-8 and NFR-20."""

import os
from collections.abc import Iterator
from uuid import uuid4

import pytest
from rag.compliance.retrieve import dense
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

from app.models import Base, ComplianceChunk, ComplianceDocument
from app.services.compliance_retrieval import retrieve_top_chunks


@pytest.fixture
def postgres_engine() -> Iterator[Engine]:
    database_url = os.getenv("DATABASE_URL", "")
    if not database_url.startswith("postgresql"):
        pytest.skip("Set DATABASE_URL to a disposable PostgreSQL database")

    admin_engine = create_engine(database_url)
    schema = f"retrieval_parity_{uuid4().hex}"
    test_engine = None
    vector_extension_created = False
    try:
        with admin_engine.begin() as connection:
            extension_exists = connection.execute(
                text(
                    "SELECT EXISTS (SELECT 1 FROM pg_extension "
                    "WHERE extname = 'vector')"
                )
            ).scalar_one()
            if not extension_exists:
                connection.execute(text("CREATE EXTENSION vector"))
                vector_extension_created = True
            connection.execute(text(f'CREATE SCHEMA "{schema}"'))

        test_engine = create_engine(
            database_url,
            connect_args={"options": f"-csearch_path={schema},public"},
        )
        Base.metadata.create_all(test_engine)
        yield test_engine
    finally:
        if test_engine is not None:
            test_engine.dispose()
        with admin_engine.begin() as connection:
            connection.execute(text(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE'))
            if vector_extension_created:
                connection.execute(text("DROP EXTENSION vector"))
        admin_engine.dispose()


def test_postgres_dense_retrieval_matches_evaluation_retrieval(postgres_engine):
    query_vector = [1.0, 0.0, 0.0]
    with Session(postgres_engine) as session:
        active_document = ComplianceDocument(
            file_name="active.pdf",
            title="Active source",
            issuing_body="FBR",
            document_type="statute",
            source_url="https://example.test/active",
            effective_date="2026-06-30",
            consolidation_date=None,
            retrieved_at=None,
            content_sha256="a" * 64,
            scope_note="",
            is_active=True,
        )
        inactive_document = ComplianceDocument(
            file_name="inactive.pdf",
            title="Inactive source",
            issuing_body="FBR",
            document_type="statute",
            source_url="https://example.test/inactive",
            effective_date="2025-06-30",
            consolidation_date=None,
            retrieved_at=None,
            content_sha256="b" * 64,
            scope_note="",
            is_active=False,
        )
        active_chunks = [
            ComplianceChunk(
                document=active_document,
                chunk_id="active-strong",
                page_number=1,
                section="1",
                text="Strong match",
                embedding=[1.0, 0.0, 0.0],
                embedding_model="candidate-v1",
            ),
            ComplianceChunk(
                document=active_document,
                chunk_id="active-second",
                page_number=2,
                section="2",
                text="Second match",
                embedding=[0.8, 0.6, 0.0],
                embedding_model="candidate-v1",
            ),
            ComplianceChunk(
                document=active_document,
                chunk_id="active-below-threshold",
                page_number=3,
                section="3",
                text="Below the minimum similarity",
                embedding=[0.0, 1.0, 0.0],
                embedding_model="candidate-v1",
            ),
            ComplianceChunk(
                document=active_document,
                chunk_id="different-model",
                page_number=4,
                section="4",
                text="Different embedding model",
                embedding=[1.0, 0.0, 0.0],
                embedding_model="old-model",
            ),
        ]
        inactive_chunk = ComplianceChunk(
            document=inactive_document,
            chunk_id="inactive-match",
            page_number=1,
            section="1",
            text="Inactive source match",
            embedding=[1.0, 0.0, 0.0],
            embedding_model="candidate-v1",
        )
        session.add_all(
            [active_document, inactive_document, *active_chunks, inactive_chunk]
        )
        session.flush()

        evaluation_results = dense(
            query_vector,
            active_chunks[:3],
            top_k=5,
            minimum_score=0.1,
        )
        deployed_results = retrieve_top_chunks(
            session,
            query_embedding=query_vector,
            embedding_model="candidate-v1",
            top_k=5,
            minimum_similarity=0.1,
        )

        assert session.get_bind().dialect.name == "postgresql"
        assert [row.chunk.chunk_id for row in deployed_results] == [
            row.chunk.chunk_id for row in evaluation_results
        ]
        assert [row.similarity for row in deployed_results] == pytest.approx(
            [row.similarity for row in evaluation_results]
        )
