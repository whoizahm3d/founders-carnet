import hashlib
import re
from dataclasses import replace
from pathlib import Path

from rag.compliance.chunking import CitationChunk
from rag.compliance.documents import ExtractedPage
from rag.compliance.ingestion import CorpusDocument
from rag.compliance.scoping import apply_corpus_scope
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.models import Base, ComplianceChunk, ComplianceDocument
from app.services.compliance_retrieval import retrieve_top_chunks
from app.services.corpus_indexer import (
    SourceNotWhitelistedError,
    _IndexingSentenceTransformerEncoder,
    _load_source_whitelist,
    _validate_active_sources,
    index_corpus,
)


class FakeEncoder:
    def encode(self, texts):
        return tuple((1.0, 0.0) for _ in texts)


def _test_whitelist(tmp_path: Path) -> Path:
    path = tmp_path / "scrape_whitelist.json"
    path.write_text('{"FBR": ["example.test"]}', encoding="utf-8")
    return path


def test_e5_indexer_reserves_tokens_for_passage_prefix() -> None:
    class FakeTokenizer:
        def __call__(
            self,
            text: str,
            *,
            add_special_tokens=True,
            truncation=False,
            return_offsets_mapping=False,
        ) -> dict[str, object]:
            matches = list(re.finditer(r"\S+", text))
            token_ids = list(range(len(matches)))
            if add_special_tokens:
                token_ids = [-1, *token_ids, -1]
            result = {"input_ids": token_ids}
            if return_offsets_mapping:
                result["offset_mapping"] = [match.span() for match in matches]
            return result

    class FakeModel:
        tokenizer = FakeTokenizer()
        max_seq_length = 512

        def encode(self, texts: list[str], **kwargs: object) -> list[list[float]]:
            return [[1.0, 0.0] for _ in texts]

    chunk = CitationChunk(
        chunk_id="sample:1:0",
        document_file="sample.txt",
        document_title="Sample",
        issuing_body="Test",
        document_type="guide",
        source_url="https://example.test/source",
        effective_date=None,
        consolidation_date=None,
        retrieved_at=None,
        source_sha256="0" * 64,
        page_number=1,
        section=None,
        heading_path=("Sample",),
        token_count=510,
        text=" ".join(["token"] * 510),
    )
    encoder = _IndexingSentenceTransformerEncoder(
        "intfloat/multilingual-e5-base", model=FakeModel()
    )

    prepared_chunks = encoder.prepare_chunks((chunk,))
    assert len(prepared_chunks) > 1
    assert all(
        not prepared.text.startswith("passage: ") for prepared in prepared_chunks
    )
    encoder.encode_passages([prepared.text for prepared in prepared_chunks])


def _corpus_document(file_name: str) -> CorpusDocument:
    return CorpusDocument(
        file=file_name,
        title="Test document",
        issuing_body="Test issuer",
        document_type="statute",
        source_url="https://example.test/source",
        effective_date=None,
        consolidation_date=None,
        retrieved_at=None,
        content_sha256="0" * 64,
        scope_note="Test scope",
        is_active=True,
    )


def test_companies_act_scope_keeps_allowed_parts_and_sections():
    pages = (
        ExtractedPage(
            page_number=1,
            text=(
                "PART I\n1. Preliminary\nallowed part one\n"
                "PART II\n3. Court\nexcluded part two\n"
                "PART IV\n9. Incorporation\nallowed part four\n"
                "PART V\n10. Shares\nexcluded part five\n"
                "PART XII\n462. Registration offices\nallowed exception\n"
                "474. Enforcing compliance\nexcluded exception\n"
            ),
        ),
    )

    scoped = apply_corpus_scope(
        _corpus_document("Companies Act 2017, updated 18 Aug 2022 (SECP).pdf"),
        pages,
    )

    text = "\n".join(page.text for page in scoped)
    assert "allowed part one" in text
    assert "allowed part four" in text
    assert "allowed exception" in text
    assert "excluded part two" not in text
    assert "excluded part five" not in text
    assert "excluded exception" not in text


def test_income_tax_scope_keeps_only_manifested_sections_and_division():
    pages = (
        ExtractedPage(
            page_number=1,
            text=(
                "2. Definitions\n(62A) permitted definition\n(62B) excluded definition\n"
                "154A. Permitted section\npermitted section text\n"
                "154B. Excluded section\nexcluded section text\n"
                "FIRST SCHEDULE\nPART II\nDIVISION IVA\nwrong part\n"
                "PART III\nDIVISION IVA\npermitted division\n"
                "DIVISION IVB\nexcluded division\n"
            ),
        ),
    )

    scoped = apply_corpus_scope(
        _corpus_document("Income Tax Ordinance 2001, amended to 30 Jun 2026 (FBR).pdf"),
        pages,
    )

    text = "\n".join(page.text for page in scoped)
    assert "permitted definition" in text
    assert "excluded definition" not in text
    assert "permitted section text" in text
    assert "excluded section text" not in text
    assert "permitted division" in text
    assert "wrong part" not in text
    assert "excluded division" not in text


def test_indexer_verifies_and_persists_text_source_chunks(tmp_path: Path):
    corpus_dir = tmp_path / "data"
    corpus_dir.mkdir()
    source_path = corpus_dir / "sample.txt"
    source_text = "Section 1. Procedure\nFollow the published steps."
    source_path.write_text(source_text, encoding="utf-8")
    source_hash = hashlib.sha256(source_path.read_bytes()).hexdigest()
    manifest_path = tmp_path / "corpus_manifest.md"
    manifest_path.write_text(
        """| file | title | issuing_body | document_type | source_url | effective_date | consolidation_date | retrieved_at | content_sha256 | scope_note | is_active |
|---|---|---|---|---|---|---|---|---|---|---|
| `sample.txt` | Sample Guide | FBR | guide | <https://example.test/source> | 2026-06-30 |  | 2026-10-04 | `"""
        + source_hash
        + "` | Procedure only. | true |\n",
        encoding="utf-8",
    )
    engine = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)

    with Session(engine) as session:
        summary = index_corpus(
            session,
            manifest_path=manifest_path,
            corpus_dir=corpus_dir,
            encoder=FakeEncoder(),
            embedding_model="candidate-v1",
            whitelist_path=_test_whitelist(tmp_path),
        )
        document = session.scalar(select(ComplianceDocument))
        chunks = session.scalars(select(ComplianceChunk)).all()

        assert summary.indexed_files == ("sample.txt",)
        assert summary.chunk_count == 1
        assert document is not None
        assert document.content_sha256 == source_hash
        assert chunks[0].embedding_model == "candidate-v1"
        assert chunks[0].embedding == [1.0, 0.0]
        assert chunks[0].section == "1"
        assert chunks[0].heading_path == ["Section 1 - Procedure"]
        assert chunks[0].effective_date == "2026-06-30"
        assert len(chunks[0].corpus_version) == 64

    engine.dispose()


def test_changed_source_is_versioned_without_replacing_historical_chunks(
    tmp_path: Path,
):
    corpus_dir = tmp_path / "data"
    corpus_dir.mkdir()
    source_path = corpus_dir / "sample.txt"
    manifest_path = tmp_path / "corpus_manifest.md"
    engine = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)

    def write_manifest(source_hash: str) -> None:
        manifest_path.write_text(
            """| file | title | issuing_body | document_type | source_url | effective_date | consolidation_date | retrieved_at | content_sha256 | scope_note | is_active |
|---|---|---|---|---|---|---|---|---|---|---|
| `sample.txt` | Sample Guide | FBR | guide | <https://example.test/source> | 2026-06-30 |  | 2026-10-04 | `"""
            + source_hash
            + "` | Procedure only. | true |\n",
            encoding="utf-8",
        )

    with Session(engine) as session:
        old_text = "Section 1. Procedure\nPrior published steps."
        source_path.write_text(old_text, encoding="utf-8")
        old_hash = hashlib.sha256(source_path.read_bytes()).hexdigest()
        write_manifest(old_hash)
        index_corpus(
            session,
            manifest_path=manifest_path,
            corpus_dir=corpus_dir,
            encoder=FakeEncoder(),
            embedding_model="candidate-v1",
            whitelist_path=_test_whitelist(tmp_path),
        )
        old_document = session.scalar(select(ComplianceDocument))
        assert old_document is not None
        old_chunks = session.scalars(
            select(ComplianceChunk).where(
                ComplianceChunk.document_id == old_document.id
            )
        ).all()
        old_chunk_ids = {chunk.chunk_id for chunk in old_chunks}

        new_text = "Section 1. Procedure\nCurrent published steps."
        source_path.write_text(new_text, encoding="utf-8")
        new_hash = hashlib.sha256(source_path.read_bytes()).hexdigest()
        write_manifest(new_hash)
        summary = index_corpus(
            session,
            manifest_path=manifest_path,
            corpus_dir=corpus_dir,
            encoder=FakeEncoder(),
            embedding_model="candidate-v1",
            whitelist_path=_test_whitelist(tmp_path),
        )

        documents = session.scalars(
            select(ComplianceDocument).order_by(ComplianceDocument.id)
        ).all()
        active_document = session.scalar(
            select(ComplianceDocument).where(ComplianceDocument.is_active.is_(True))
        )
        all_chunks = session.scalars(
            select(ComplianceChunk).order_by(ComplianceChunk.id)
        ).all()
        retrieved = retrieve_top_chunks(
            session,
            query_embedding=(1.0, 0.0),
            embedding_model="candidate-v1",
            top_k=10,
        )

        assert summary.indexed_files == ("sample.txt",)
        assert len(documents) == 2
        assert documents[0].content_sha256 == old_hash
        assert documents[0].is_active is False
        assert active_document is not None
        assert active_document.content_sha256 == new_hash
        assert active_document.id != old_document.id
        assert old_chunk_ids.issubset({chunk.chunk_id for chunk in all_chunks})
        active_chunks = [
            chunk for chunk in all_chunks if chunk.document_id == active_document.id
        ]
        assert active_chunks
        assert all(f":source-{new_hash}" in chunk.chunk_id for chunk in active_chunks)
        assert {item.chunk.text for item in retrieved} == {
            "Section 1 - Procedure\nCurrent published steps."
        }

        repeated = index_corpus(
            session,
            manifest_path=manifest_path,
            corpus_dir=corpus_dir,
            encoder=FakeEncoder(),
            embedding_model="candidate-v1",
            whitelist_path=_test_whitelist(tmp_path),
        )
        assert repeated.indexed_files == ()
        assert len(session.scalars(select(ComplianceDocument)).all()) == 2
        assert len(session.scalars(select(ComplianceChunk)).all()) == len(all_chunks)

    engine.dispose()


def test_hash_mismatch_prevents_indexing(tmp_path: Path):
    from rag.compliance.ingestion import CorpusIntegrityError

    corpus_dir = tmp_path / "data"
    corpus_dir.mkdir()
    (corpus_dir / "sample.txt").write_text(
        "Section 1. Changed\nText.", encoding="utf-8"
    )
    manifest_path = tmp_path / "corpus_manifest.md"
    manifest_path.write_text(
        """| file | title | issuing_body | document_type | source_url | effective_date | consolidation_date | retrieved_at | content_sha256 | scope_note | is_active |
|---|---|---|---|---|---|---|---|---|---|---|
| `sample.txt` | Sample | FBR | guide | <https://example.test> | 2026-06-30 |  |  | `"""
        + "0" * 64
        + "` | Test. | true |\n",
        encoding="utf-8",
    )
    engine = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    with Session(engine) as session:
        try:
            index_corpus(
                session,
                manifest_path=manifest_path,
                corpus_dir=corpus_dir,
                encoder=FakeEncoder(),
                embedding_model="candidate-v1",
                whitelist_path=_test_whitelist(tmp_path),
            )
        except CorpusIntegrityError:
            pass
        else:
            raise AssertionError("Hash mismatch must block indexing")
        assert session.scalar(select(ComplianceDocument)) is None
    engine.dispose()


def test_indexer_repairs_missing_chunks_and_null_embeddings_without_duplicates(
    tmp_path: Path,
):
    corpus_dir = tmp_path / "data"
    corpus_dir.mkdir()
    source_path = corpus_dir / "sample.txt"
    # Keep this fixture above the production 500-token chunk target so it
    # exercises repair behavior with multiple chunks after target sizing changed.
    source_text = "Section 1. Procedure\n" + "\n".join(
        f"({index}) Follow the published steps." for index in range(1, 151)
    )
    source_path.write_text(source_text, encoding="utf-8")
    source_hash = hashlib.sha256(source_path.read_bytes()).hexdigest()
    manifest_path = tmp_path / "corpus_manifest.md"
    manifest_path.write_text(
        """| file | title | issuing_body | document_type | source_url | effective_date | consolidation_date | retrieved_at | content_sha256 | scope_note | is_active |
|---|---|---|---|---|---|---|---|---|---|---|
| `sample.txt` | Sample Guide | FBR | guide | <https://example.test/source> | 2026-06-30 |  | 2026-10-04 | `"""
        + source_hash
        + "` | Procedure only. | true |\n",
        encoding="utf-8",
    )
    engine = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)

    with Session(engine) as session:
        index_corpus(
            session,
            manifest_path=manifest_path,
            corpus_dir=corpus_dir,
            encoder=FakeEncoder(),
            embedding_model="candidate-v1",
            whitelist_path=_test_whitelist(tmp_path),
        )
        document = session.scalar(select(ComplianceDocument))
        chunks = session.scalars(select(ComplianceChunk)).all()
        assert document is not None
        assert len(chunks) >= 2

        # Simulate a prior interrupted/partial index: one vector is missing and
        # one expected chunk was never persisted.
        chunks[0].embedding = None
        session.delete(chunks[-1])
        session.commit()

        repaired = index_corpus(
            session,
            manifest_path=manifest_path,
            corpus_dir=corpus_dir,
            encoder=FakeEncoder(),
            embedding_model="candidate-v1",
            whitelist_path=_test_whitelist(tmp_path),
        )
        repaired_chunks = session.scalars(
            select(ComplianceChunk).where(ComplianceChunk.document_id == document.id)
        ).all()
        assert repaired.indexed_files == ("sample.txt",)
        assert repaired.chunk_count == 2
        assert len(repaired_chunks) == len(chunks)
        assert all(chunk.embedding == [1.0, 0.0] for chunk in repaired_chunks)

        repeated = index_corpus(
            session,
            manifest_path=manifest_path,
            corpus_dir=corpus_dir,
            encoder=FakeEncoder(),
            embedding_model="candidate-v1",
            whitelist_path=_test_whitelist(tmp_path),
        )
        assert repeated.indexed_files == ()
        assert len(session.scalars(select(ComplianceChunk)).all()) == len(chunks)

    engine.dispose()


def test_active_source_outside_issuer_whitelist_fails_closed():
    source = replace(
        _corpus_document("sample.txt"),
        issuing_body="FBR",
        source_url="https://unlisted.test/source",
    )
    allowed_hosts = _load_source_whitelist(
        Path(__file__).resolve().parents[1] / "app" / "config" / "scrape_whitelist.json"
    )

    try:
        _validate_active_sources((source,), allowed_hosts)
    except SourceNotWhitelistedError as exc:
        assert "not allowed" in str(exc)
    else:
        raise AssertionError("An unlisted active source must be rejected")
