"""Embed study profiles, cache vectors, and score pairs with cosine similarity."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
from collections.abc import Sequence
from pathlib import Path
from typing import Any, Protocol

import numpy as np
from ml.reranker.build_pairs import load_jsonl
from ml.reranker.config import (
    DATA_DIR,
    DEFAULT_EMBEDDING_MODEL,
    EMBEDDING_BATCH_SIZE,
)
from ml.reranker.match_text import (
    apply_e5_prefix,
    profile_match_text,
    startup_match_text,
)
from ml.reranker.schemas import StudyCandidate, StudyPair, StudyStartup


class Encoder(Protocol):
    """Minimal embedding encoder interface."""

    def encode(self, texts: Sequence[str]) -> list[list[float]]:
        """Encode a sequence of texts into float vectors."""
        ...


class SentenceTransformerEncoder:
    """Lazy SentenceTransformer wrapper matching backend E5 prefixing and norm."""

    def __init__(
        self,
        model_name: str = DEFAULT_EMBEDDING_MODEL,
        *,
        batch_size: int = EMBEDDING_BATCH_SIZE,
        model: Any | None = None,
    ) -> None:
        if not model_name.strip():
            raise ValueError("Embedding model name must not be empty")
        self.model_name = model_name
        self.batch_size = batch_size
        self._model = model

    def _load_model(self) -> Any:
        if self._model is None:
            from sentence_transformers import SentenceTransformer

            self._model = SentenceTransformer(self.model_name)
        return self._model

    def encode(self, texts: Sequence[str]) -> list[list[float]]:
        if not texts:
            return []
        model = self._load_model()
        prefixed = [
            apply_e5_prefix(text, self.model_name, role="passage") for text in texts
        ]
        raw = model.encode(
            prefixed,
            batch_size=self.batch_size,
            normalize_embeddings=True,
            convert_to_numpy=True,
        )
        return [[float(val) for val in row] for row in raw]


def _text_sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def cosine_similarity(first: Sequence[float], second: Sequence[float]) -> float:
    """Compute cosine similarity between two vectors, returning 0.0 on zero norm."""
    if len(first) != len(second):
        raise ValueError("Embedding dimensions do not match")
    if not first:
        raise ValueError("Embedding must not be empty")
    norm_a = math.sqrt(math.fsum(x * x for x in first))
    norm_b = math.sqrt(math.fsum(y * y for y in second))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    dot = math.fsum(x * y for x, y in zip(first, second, strict=True))
    return dot / (norm_a * norm_b)


def _load_cache(
    cache_path: Path, model_name: str
) -> dict[str, tuple[str, list[float]]]:
    if not cache_path.exists():
        return {}
    with np.load(cache_path, allow_pickle=False) as data:
        cached_models = data["model_name"].tolist() if "model_name" in data else []
        if not cached_models or str(cached_models[0]) != model_name:
            return {}
        ids = data["ids"].tolist()
        hashes = data["hashes"].tolist()
        vectors = data["vectors"]
        cache: dict[str, tuple[str, list[float]]] = {}
        for idx, profile_id in enumerate(ids):
            cache[str(profile_id)] = (str(hashes[idx]), vectors[idx].tolist())
        return cache


def _save_cache(
    cache_path: Path,
    model_name: str,
    vectors_by_id: dict[str, tuple[str, list[float]]],
) -> None:
    sorted_ids = sorted(vectors_by_id.keys())
    hashes = [vectors_by_id[pid][0] for pid in sorted_ids]
    vectors = np.asarray(
        [vectors_by_id[pid][1] for pid in sorted_ids], dtype=np.float32
    )
    cache_path.parent.mkdir(parents=True, exist_ok=True)
    np.savez(
        cache_path,
        model_name=np.asarray([model_name]),
        ids=np.asarray(sorted_ids),
        hashes=np.asarray(hashes),
        vectors=vectors,
    )


def embed_and_score_pairs(
    data_dir: Path = DATA_DIR,
    model_name: str = DEFAULT_EMBEDDING_MODEL,
    batch_size: int = EMBEDDING_BATCH_SIZE,
    encoder: Encoder | None = None,
) -> Path:
    """Embed unique profiles with caching and write data/pairs_scored.jsonl."""
    startups = load_jsonl(data_dir / "startups.jsonl", StudyStartup)
    candidates = load_jsonl(data_dir / "candidates.jsonl", StudyCandidate)
    pairs = load_jsonl(data_dir / "pairs.jsonl", StudyPair)

    texts_by_id: dict[str, str] = {}
    for startup in startups:
        texts_by_id[startup.startup_id] = startup_match_text(startup)
    for candidate in candidates:
        texts_by_id[candidate.candidate_id] = profile_match_text(candidate)

    cache_path = data_dir / "embeddings.npz"
    cached = _load_cache(cache_path, model_name)

    vectors_by_id: dict[str, tuple[str, list[float]]] = {}
    to_encode_ids: list[str] = []
    to_encode_texts: list[str] = []
    hashes_by_id: dict[str, str] = {}

    for profile_id, text in texts_by_id.items():
        text_hash = _text_sha256(text)
        hashes_by_id[profile_id] = text_hash
        cached_entry = cached.get(profile_id)
        if cached_entry is not None and cached_entry[0] == text_hash:
            vectors_by_id[profile_id] = cached_entry
        else:
            to_encode_ids.append(profile_id)
            to_encode_texts.append(text)

    if to_encode_ids:
        active_encoder = encoder or SentenceTransformerEncoder(
            model_name=model_name, batch_size=batch_size
        )
        encoded_vectors: list[list[float]] = []
        for start in range(0, len(to_encode_texts), batch_size):
            chunk = to_encode_texts[start : start + batch_size]
            encoded_vectors.extend(active_encoder.encode(chunk))
        if len(encoded_vectors) != len(to_encode_ids):
            raise ValueError("Encoder returned unexpected number of vectors")
        for profile_id, vec in zip(to_encode_ids, encoded_vectors, strict=True):
            vectors_by_id[profile_id] = (hashes_by_id[profile_id], list(vec))
        _save_cache(cache_path, model_name, vectors_by_id)

    scored_path = data_dir / "pairs_scored.jsonl"
    with scored_path.open("w", encoding="utf-8") as handle:
        for pair in pairs:
            s_vec = vectors_by_id[pair.startup_id][1]
            c_vec = vectors_by_id[pair.candidate_id][1]
            cos_sim = round(cosine_similarity(s_vec, c_vec), 6)
            row = pair.model_dump()
            row["cosine_similarity"] = cos_sim
            row["embedding_model"] = model_name
            handle.write(json.dumps(row) + "\n")

    return scored_path


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Embed study profiles and score pairs with cosine similarity."
    )
    parser.add_argument("--data-dir", type=Path, default=DATA_DIR)
    parser.add_argument("--model", default=DEFAULT_EMBEDDING_MODEL)
    parser.add_argument("--batch-size", type=int, default=EMBEDDING_BATCH_SIZE)
    args = parser.parse_args()
    out_path = embed_and_score_pairs(
        data_dir=args.data_dir,
        model_name=args.model,
        batch_size=args.batch_size,
    )
    print(f"Wrote scored pairs to {out_path}")


if __name__ == "__main__":
    main()
