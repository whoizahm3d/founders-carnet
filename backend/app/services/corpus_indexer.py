"""Verify, chunk, embed, and persist whitelisted corpus sources (FR-8, NFR-12, NFR-14, NFR-20)."""

from __future__ import annotations

import hashlib
import json
from collections.abc import Sequence
from dataclasses import dataclass, replace
from pathlib import Path
from urllib.parse import urlsplit

from rag.compliance.chunking import CitationChunk, chunk_pages, split_chunks_for_model
from rag.compliance.documents import (
    ExtractedPage,
    NoExtractableTextError,
    cached_pdf_pages,
)
from rag.compliance.embeddings import SentenceTransformerEncoder
from rag.compliance.ingestion import CorpusDocument, parse_manifest, verify_corpus_file
from rag.compliance.scoping import apply_corpus_scope
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import SessionLocal
from app.models import ComplianceChunk, ComplianceDocument

_SCOPE_EXCLUSIONS = {
    "PSEB Industry Facilitation page.pdf": (
        "Superseded by the dated PSEB HTML snapshot; this PDF is retained for provenance only."
    ),
}


class IndexConflictError(RuntimeError):
    """Raised rather than silently replacing an already-indexed source."""


class SourceNotWhitelistedError(ValueError):
    """Raised when an active manifest source is outside its issuer's allowlist."""


@dataclass(frozen=True, slots=True)
class IndexSummary:
    indexed_files: tuple[str, ...]
    skipped_files: dict[str, str]
    chunk_count: int


class _IndexingSentenceTransformerEncoder(SentenceTransformerEncoder):
    def prepare_chunks(
        self, chunks: tuple[CitationChunk, ...]
    ) -> tuple[CitationChunk, ...]:
        if not self.model_name.startswith("intfloat/multilingual-e5"):
            return super().prepare_chunks(chunks)

        model = self._model or self._load_model()
        prefix_tokens = len(
            model.tokenizer(
                "passage: ", add_special_tokens=False, truncation=False
            )["input_ids"]
        )
        return split_chunks_for_model(
            chunks, model.tokenizer, model.max_seq_length - prefix_tokens
        )


def index_corpus(
    session: Session,
    *,
    manifest_path: Path,
    corpus_dir: Path,
    encoder: SentenceTransformerEncoder,
    embedding_model: str,
    batch_size: int = 32,
    whitelist_path: Path | None = None,
) -> IndexSummary:
    """Index only verified, text-extractable sources whose scope is enforced."""
    if batch_size < 1:
        raise ValueError("batch_size must be positive")
    if not embedding_model.strip():
        raise ValueError("embedding_model must not be empty")

    documents = parse_manifest(manifest_path.read_text(encoding="utf-8"))
    allowed_hosts = _load_source_whitelist(
        whitelist_path
        or Path(__file__).resolve().parents[1] / "config" / "scrape_whitelist.json"
    )
    _validate_active_sources(documents, allowed_hosts)
    paths = {document.file: corpus_dir / document.file for document in documents}
    corpus_version = hashlib.sha256(
        "\n".join(
            f"{document.file}:{document.content_sha256}"
            for document in sorted(documents, key=lambda item: item.file)
        ).encode("utf-8")
    ).hexdigest()
    for document in documents:
        if not document.is_active or _is_duplicate_html(document, documents):
            continue
        verify_corpus_file(paths[document.file], document.content_sha256)

    indexed_files: list[str] = []
    skipped_files: dict[str, str] = {}
    total_chunks = 0

    try:
        for document in documents:
            if not document.is_active:
                skipped_files[document.file] = "Document is inactive in the manifest."
                continue
            if document.file in _SCOPE_EXCLUSIONS:
                skipped_files[document.file] = _SCOPE_EXCLUSIONS[document.file]
                continue
            if _is_duplicate_html(document, documents):
                skipped_files[document.file] = (
                    "The text snapshot for this source is indexed instead."
                )
                continue

            try:
                pages = _read_pages(paths[document.file])
            except NoExtractableTextError as exc:
                skipped_files[document.file] = str(exc)
                continue

            pages = apply_corpus_scope(document, pages)
            chunks = chunk_pages(document, pages)
            prepare_chunks = getattr(encoder, "prepare_chunks", None)
            if prepare_chunks is not None:
                chunks = prepare_chunks(chunks)
            if not chunks:
                skipped_files[document.file] = "Source contains no extractable text."
                continue

            source_versions = session.scalars(
                select(ComplianceDocument).where(
                    ComplianceDocument.file_name == document.file
                )
            ).all()
            active_source = next(
                (item for item in source_versions if item.is_active), None
            )
            indexed_document = next(
                (
                    item
                    for item in source_versions
                    if item.content_sha256 == document.content_sha256
                ),
                None,
            )
            if active_source is not None and active_source is not indexed_document:
                active_source.is_active = False
                session.flush()

            if indexed_document is None:
                indexed_document = _document_model(document)
                session.add(indexed_document)
                session.flush()
            else:
                _update_document_model(indexed_document, document)

            versioned_source = any(
                item.id != indexed_document.id for item in source_versions
            )
            if versioned_source:
                source_suffix = f":source-{document.content_sha256}"
                chunks = tuple(
                    replace(chunk, chunk_id=f"{chunk.chunk_id}{source_suffix}")
                    for chunk in chunks
                )

            stored_chunks = session.scalars(
                select(ComplianceChunk).where(
                    ComplianceChunk.document_id == indexed_document.id
                )
            ).all()
            existing_chunks = {chunk.chunk_id: chunk for chunk in stored_chunks}
            expected_by_id: dict[str, CitationChunk] = {}
            model_suffix = hashlib.sha256(embedding_model.encode()).hexdigest()[:12]
            for chunk in chunks:
                stored = existing_chunks.get(chunk.chunk_id)
                if stored is not None and stored.text != chunk.text:
                    # Keep rows referenced by older query citations unchanged.
                    # A new chunk layout can reuse an ID for different text.
                    versioned_id = f"{chunk.chunk_id}:embedding-{model_suffix}"
                    stored_versioned = existing_chunks.get(versioned_id)
                    if (
                        stored_versioned is not None
                        and stored_versioned.text != chunk.text
                    ):
                        raise IndexConflictError(
                            f"{document.file} has conflicting versioned chunk content"
                        )
                    chunk = replace(chunk, chunk_id=versioned_id)
                expected_by_id[chunk.chunk_id] = chunk

            for chunk_id, expected in expected_by_id.items():
                stored = existing_chunks.get(chunk_id)
                if stored is None:
                    continue
                if (
                    stored.page_number != expected.page_number
                    or stored.section != expected.section
                    or stored.text != expected.text
                ):
                    raise IndexConflictError(
                        f"{document.file} has conflicting versioned chunk content"
                    )
                stored.heading_path = list(expected.heading_path)
                stored.effective_date = expected.effective_date
                stored.corpus_version = corpus_version
            chunks_to_encode = [
                chunk
                for chunk in expected_by_id.values()
                if chunk.chunk_id not in existing_chunks
                or existing_chunks[chunk.chunk_id].embedding is None
                or existing_chunks[chunk.chunk_id].embedding_model != embedding_model
            ]

            if not chunks_to_encode:
                skipped_files[document.file] = (
                    "Source hash, chunks, and embeddings are already indexed."
                )
                continue

            vectors = _encode_chunks(encoder, chunks_to_encode, batch_size)
            for chunk, vector in zip(chunks_to_encode, vectors, strict=True):
                stored = existing_chunks.get(chunk.chunk_id)
                if stored is None:
                    session.add_all(
                        _chunk_models(
                            indexed_document.id,
                            [chunk],
                            [vector],
                            embedding_model,
                            corpus_version,
                        )
                    )
                else:
                    stored.embedding = list(vector)
                    stored.embedding_model = embedding_model
                    stored.heading_path = list(chunk.heading_path)
                    stored.effective_date = chunk.effective_date
                    stored.corpus_version = corpus_version
            indexed_files.append(document.file)
            total_chunks += len(chunks_to_encode)

        session.commit()
    except Exception:
        session.rollback()
        raise

    return IndexSummary(
        indexed_files=tuple(indexed_files),
        skipped_files=skipped_files,
        chunk_count=total_chunks,
    )


def _load_source_whitelist(path: Path) -> dict[str, set[str]]:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SourceNotWhitelistedError("Cannot load the source whitelist") from exc
    if not isinstance(raw, dict) or not raw:
        raise SourceNotWhitelistedError("Source whitelist must be a non-empty object")
    result: dict[str, set[str]] = {}
    for issuer, hosts in raw.items():
        if (
            not isinstance(issuer, str)
            or not issuer.strip()
            or not isinstance(hosts, list)
            or not hosts
            or any(not isinstance(host, str) or not host.strip() for host in hosts)
        ):
            raise SourceNotWhitelistedError("Source whitelist has an invalid entry")
        result[issuer.strip().casefold()] = {host.strip().casefold() for host in hosts}
    return result


def _validate_active_sources(
    documents: Sequence[CorpusDocument], allowed_hosts: dict[str, set[str]]
) -> None:
    for document in documents:
        if not document.is_active:
            continue
        parsed = urlsplit(document.source_url)
        hostname = parsed.hostname.casefold() if parsed.hostname else ""
        if (
            parsed.scheme.casefold() != "https"
            or not hostname
            or parsed.username is not None
            or parsed.password is not None
        ):
            raise SourceNotWhitelistedError(
                f"Active source {document.file!r} must have an HTTPS source URL"
            )
        issuer_key = next(
            (
                key
                for key in allowed_hosts
                if document.issuing_body.strip().casefold().startswith(key)
            ),
            None,
        )
        if issuer_key is None or hostname not in allowed_hosts[issuer_key]:
            raise SourceNotWhitelistedError(
                f"Active source {document.file!r} is not allowed for its issuing body"
            )


def _read_pages(path: Path) -> tuple[ExtractedPage, ...]:
    if path.suffix.lower() == ".pdf":
        return cached_pdf_pages(
            path, Path(__file__).resolve().parents[3] / "rag" / "cache"
        )
    if path.suffix.lower() == ".txt":
        text = path.read_text(encoding="utf-8").strip()
        if not text:
            raise NoExtractableTextError(f"No text in {path.name}")
        return (ExtractedPage(page_number=1, text=text),)
    raise NoExtractableTextError(f"Unsupported corpus format: {path.suffix}")


def _is_duplicate_html(
    document: CorpusDocument, documents: Sequence[CorpusDocument]
) -> bool:
    return document.file.lower().endswith(".html") and any(
        other.source_url == document.source_url and other.file.lower().endswith(".txt")
        for other in documents
    )


def _encode_chunks(
    encoder: SentenceTransformerEncoder,
    chunks: Sequence[CitationChunk],
    batch_size: int,
) -> tuple[tuple[float, ...], ...]:
    vectors: list[tuple[float, ...]] = []
    expected_dimensions: int | None = None
    for start in range(0, len(chunks), batch_size):
        batch = chunks[start : start + batch_size]
        encode_passages = getattr(encoder, "encode_passages", encoder.encode)
        batch_vectors = encode_passages([chunk.text for chunk in batch])
        if len(batch_vectors) != len(batch):
            raise ValueError("Embedding count does not match chunk count")
        for vector in batch_vectors:
            normalized = tuple(float(value) for value in vector)
            if not normalized:
                raise ValueError("Embedding vectors must not be empty")
            if expected_dimensions is None:
                expected_dimensions = len(normalized)
            elif len(normalized) != expected_dimensions:
                raise ValueError("Embedding dimensions are inconsistent")
            vectors.append(normalized)
    return tuple(vectors)


def _document_model(source: CorpusDocument) -> ComplianceDocument:
    return ComplianceDocument(
        file_name=source.file,
        title=source.title,
        issuing_body=source.issuing_body,
        document_type=source.document_type,
        source_url=source.source_url,
        effective_date=source.effective_date,
        consolidation_date=source.consolidation_date,
        retrieved_at=source.retrieved_at,
        content_sha256=source.content_sha256,
        scope_note=source.scope_note,
        is_active=source.is_active,
    )


def _update_document_model(
    target: ComplianceDocument, source: CorpusDocument
) -> None:
    target.title = source.title
    target.issuing_body = source.issuing_body
    target.document_type = source.document_type
    target.source_url = source.source_url
    target.effective_date = source.effective_date
    target.consolidation_date = source.consolidation_date
    target.retrieved_at = source.retrieved_at
    target.content_sha256 = source.content_sha256
    target.scope_note = source.scope_note
    target.is_active = source.is_active


def _chunk_models(
    document_id: int,
    chunks: Sequence[CitationChunk],
    vectors: Sequence[Sequence[float]],
    embedding_model: str,
    corpus_version: str,
) -> list[ComplianceChunk]:
    return [
        ComplianceChunk(
            document_id=document_id,
            chunk_id=chunk.chunk_id,
            page_number=chunk.page_number,
            section=chunk.section,
            heading_path=list(chunk.heading_path),
            effective_date=chunk.effective_date,
            corpus_version=corpus_version,
            text=chunk.text,
            embedding=list(vector),
            embedding_model=embedding_model,
        )
        for chunk, vector in zip(chunks, vectors, strict=True)
    ]


def main() -> None:
    settings = get_settings()
    if not settings.embedding_model_name:
        raise SystemExit("Configure EMBEDDING_MODEL_NAME before indexing the corpus")

    repository_root = Path(__file__).resolve().parents[3]
    with SessionLocal() as session:
        summary = index_corpus(
            session,
            manifest_path=repository_root / "rag" / "corpus_manifest.md",
            corpus_dir=repository_root / "rag" / "data",
            encoder=_IndexingSentenceTransformerEncoder(
                settings.embedding_model_name
            ),
            embedding_model=settings.embedding_model_name,
        )

    print(
        f"Indexed {len(summary.indexed_files)} documents and {summary.chunk_count} chunks"
    )
    for file_name, reason in summary.skipped_files.items():
        print(f"Skipped {file_name}: {reason}")


if __name__ == "__main__":
    main()
