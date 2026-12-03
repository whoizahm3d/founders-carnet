"""Offline tests for ml.reranker.build_pairs and factor parity."""

import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from ml.reranker.build_pairs import build_pairs, render_for_labeler, run_build_pairs
from ml.reranker.config import FACTOR_KEYS
from ml.reranker.factors import score_profile
from ml.reranker.generate_profiles import (
    generate_candidates,
    generate_startups,
    write_profiles,
)


def test_build_pairs_split_isolation_and_hard_rules():
    startups = generate_startups(count=20, seed=42)
    candidates = generate_candidates(
        num_mentors=20, num_investors=20, num_talent=25, seed=42
    )
    pairs, summary = build_pairs(
        startups, candidates, seed=42, min_per_type=12, max_per_type=15
    )

    assert summary["total_pairs"] == len(pairs)
    assert summary["labeled_by_hard_rule"] > 0

    startup_by_id = {s.startup_id: s for s in startups}
    cand_by_id = {c.candidate_id: c for c in candidates}
    splits_by_startup: dict[str, set[str]] = {}
    pending_counts: dict[tuple[str, str], int] = {}

    for pair in pairs:
        splits_by_startup.setdefault(pair.startup_id, set()).add(pair.split)
        s = startup_by_id[pair.startup_id]
        c = cand_by_id[pair.candidate_id]
        expected_same_city = int(
            s.location.strip().casefold() == c.location.strip().casefold()
        )
        assert pair.same_city == expected_same_city

        if pair.candidate_type in ("mentor", "investor"):
            assert pair.label_reason != "hard_rule:location_mismatch"
        if pair.candidate_type == "talent":
            assert pair.factors["ticket_fit"] == 1.0
        if pair.label_source == "hard_rule":
            assert pair.labeled is True
            assert pair.label == 0
            assert pair.label_reason is not None
            assert pair.label_reason.startswith("hard_rule:")
        else:
            assert pair.labeled is False
            assert pair.label is None
            key = (pair.startup_id, pair.candidate_type)
            pending_counts[key] = pending_counts.get(key, 0) + 1

    assert all(len(splits) == 1 for splits in splits_by_startup.values())

    verified_startups = [s for s in startups if s.is_verified]
    assert verified_startups
    for s in verified_startups:
        for c_type in ("mentor", "investor", "talent"):
            assert pending_counts.get((s.startup_id, c_type), 0) >= 8

    assert summary["startups_with_min_8_pending_per_type"] == len(verified_startups)
    assert set(summary["pending_llm_by_candidate_type"]) == {
        "investor",
        "mentor",
        "talent",
    }
    assert set(summary["pending_llm_by_split"]) == {"train", "validation", "test"}


def test_render_for_labeler_excludes_factor_and_model_keys():
    startups = generate_startups(count=2, seed=42)
    candidates = generate_candidates(num_mentors=2, num_investors=2, num_talent=2, seed=42)
    forbidden = set(FACTOR_KEYS) | {
        "cosine_similarity",
        "salary_fit",
        "work_mode_fit",
    }
    for candidate in candidates:
        rendered = render_for_labeler(startups[0], candidate)
        for key in forbidden:
            assert key not in rendered
        assert "Pre-computed facts (correct, do not recompute):" in rendered
        assert "- Same sector:" in rendered
        assert "- Candidate preferred stages include the startup stage:" in rendered
        assert "- Shared skills:" in rendered
        assert "- Same city:" in rendered
        if candidate.candidate_type == "investor":
            assert "- Ticket range vs funding need:" in rendered
        if candidate.candidate_type == "talent":
            assert (
                "- Salary overlap (inclusive, touching ranges count as overlap):"
                in rendered
            )
            assert "- Work mode:" in rendered


def test_run_build_pairs_writes_summary_and_jsonl(tmp_path: Path):
    write_profiles(output_dir=tmp_path, seed=42)
    pairs_path, summary_path = run_build_pairs(data_dir=tmp_path, seed=42)
    assert pairs_path.exists()
    assert summary_path.exists()
    summary = json.loads(summary_path.read_text(encoding="utf-8"))
    assert summary["rubric_version"] == "v2"
    assert set(summary["candidate_types"]) == {"investor", "mentor", "talent"}


def test_factors_match_backend_score_profile():
    repo_root = Path(__file__).resolve().parents[3]
    backend_dir = str(repo_root / "backend")
    if backend_dir not in sys.path:
        sys.path.insert(0, backend_dir)
    try:
        from app.services.matching import score_profile as backend_score_profile
    except ImportError:
        pytest.skip("backend dependencies are not installed in this environment")

    startups = generate_startups(count=3, seed=42)
    candidates = generate_candidates(num_mentors=2, num_investors=2, num_talent=2, seed=42)
    for startup in startups:
        startup_ns = SimpleNamespace(**startup.model_dump())
        for candidate in candidates:
            cand_ns = SimpleNamespace(**candidate.model_dump())
            assert score_profile(startup, candidate) == backend_score_profile(
                startup_ns, cand_ns
            )
