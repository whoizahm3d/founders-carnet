"""Offline tests for ml.reranker.embed_pairs and match_text parity."""

import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from ml.reranker.build_pairs import run_build_pairs
from ml.reranker.embed_pairs import embed_and_score_pairs
from ml.reranker.generate_profiles import (
    generate_candidates,
    generate_startups,
    write_profiles,
)
from ml.reranker.match_text import profile_match_text, startup_match_text


class FakeEncoder:
    """Deterministic offline encoder that records encoded texts."""

    def __init__(self) -> None:
        self.calls: list[list[str]] = []

    def encode(self, texts):
        batch = list(texts)
        self.calls.append(batch)
        vectors = []
        for text in batch:
            h1 = sum(ord(ch) for ch in text) % 97 + 1.0
            h2 = len(text) % 53 + 1.0
            norm = (h1 * h1 + h2 * h2) ** 0.5
            vectors.append([h1 / norm, h2 / norm])
        return vectors


def test_embed_pairs_cache_reuse_and_cosine_range(tmp_path: Path):
    write_profiles(output_dir=tmp_path, seed=42)
    pairs_path, _ = run_build_pairs(data_dir=tmp_path, seed=42)
    original_pairs_bytes = pairs_path.read_bytes()

    encoder = FakeEncoder()
    scored_path = embed_and_score_pairs(
        data_dir=tmp_path,
        model_name="fake-e5",
        batch_size=32,
        encoder=encoder,
    )
    assert scored_path.exists()
    assert (tmp_path / "embeddings.npz").exists()
    assert pairs_path.read_bytes() == original_pairs_bytes

    first_call_texts = sum(len(c) for c in encoder.calls)
    assert first_call_texts > 0

    rows = [
        json.loads(line)
        for line in scored_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    assert rows
    for row in rows:
        assert -1.0 <= row["cosine_similarity"] <= 1.0
        assert row["embedding_model"] == "fake-e5"

    # Second run with unchanged profiles must reuse cache and encode 0 texts.
    encoder.calls.clear()
    embed_and_score_pairs(
        data_dir=tmp_path,
        model_name="fake-e5",
        batch_size=32,
        encoder=encoder,
    )
    assert encoder.calls == []


def test_match_text_parity_with_backend():
    repo_root = Path(__file__).resolve().parents[3]
    backend_dir = str(repo_root / "backend")
    if backend_dir not in sys.path:
        sys.path.insert(0, backend_dir)
    try:
        from app.services.matching import (
            profile_match_text as backend_profile_match_text,
        )
        from app.services.matching import (
            startup_match_text as backend_startup_match_text,
        )
    except ImportError:
        pytest.skip("backend dependencies are not installed in this environment")

    startup = generate_startups(count=2, seed=42)[0]
    candidate = generate_candidates(num_mentors=1, num_investors=1, num_talent=1, seed=42)[0]

    startup_ns = SimpleNamespace(**startup.model_dump(), description=startup.summary)
    cand_ns = SimpleNamespace(**candidate.model_dump())

    assert startup_match_text(startup) == backend_startup_match_text(startup_ns)
    assert profile_match_text(candidate) == backend_profile_match_text(cand_ns)
