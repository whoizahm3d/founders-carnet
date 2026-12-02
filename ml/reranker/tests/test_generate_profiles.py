"""Offline tests for ml.reranker.generate_profiles."""

from pathlib import Path

from ml.reranker.config import (
    CITIES,
    NUM_INVESTORS,
    NUM_MENTORS,
    NUM_STARTUPS,
    NUM_TALENT,
    SECTORS,
)
from ml.reranker.generate_profiles import (
    generate_candidates,
    generate_startups,
    write_profiles,
)


def test_generate_profiles_counts_and_ranges():
    startups = generate_startups()
    candidates = generate_candidates()

    assert len(startups) == NUM_STARTUPS
    assert len(candidates) == NUM_MENTORS + NUM_INVESTORS + NUM_TALENT

    assert all(1 <= s.team_size <= 200 for s in startups)
    assert all(s.location in CITIES for s in startups)
    assert all(s.sector in SECTORS for s in startups)
    assert any(not s.is_registered for s in startups)
    assert any(s.customer_count == 0 and s.monthly_revenue is None for s in startups)
    assert any(s.work_mode == "remote" for s in startups)
    assert any(not s.is_verified for s in startups)

    assert any(not c.is_open or c.availability == "closed" for c in candidates)
    talent = [c for c in candidates if c.candidate_type == "talent"]
    assert len(talent) == NUM_TALENT
    assert all(0 <= c.years_experience <= 20 for c in talent)


def test_generate_profiles_is_deterministic_and_writes_jsonl(tmp_path: Path):
    first = generate_startups(count=10, seed=42)
    second = generate_startups(count=10, seed=42)
    assert first == second

    startups_path, candidates_path = write_profiles(output_dir=tmp_path, seed=42)
    assert startups_path.exists()
    assert candidates_path.exists()
    assert len(startups_path.read_text(encoding="utf-8").splitlines()) == NUM_STARTUPS
