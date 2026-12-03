"""Offline tests for ml.reranker.pilot."""

import json
from collections import Counter
from pathlib import Path

from ml.reranker.build_pairs import build_pairs
from ml.reranker.generate_profiles import generate_candidates, generate_startups
from ml.reranker.pilot import run_select, select_pilot_pairs


def test_pilot_select_whole_groups_and_determinism(tmp_path: Path):
    startups = generate_startups(count=40, seed=42)
    candidates = generate_candidates(
        num_mentors=20, num_investors=20, num_talent=25, seed=42
    )
    pairs, _ = build_pairs(startups, candidates, seed=42)

    s1 = select_pilot_pairs(pairs, seed=42, pilot_startups=3)
    s2 = select_pilot_pairs(pairs, seed=42, pilot_startups=3)
    assert s1 == s2
    assert s1

    by_id = {p.pair_id: p for p in pairs}
    chosen_startups = {by_id[pid].startup_id for pid in s1}
    assert len(chosen_startups) == 3

    types_seen: Counter[str] = Counter()
    for pid in s1:
        pair = by_id[pid]
        assert pair.split == "test"
        assert pair.label_source == "pending_llm"
        types_seen[pair.candidate_type] += 1

    assert set(types_seen.keys()) == {"mentor", "investor", "talent"}

    expected_all = {
        p.pair_id
        for p in pairs
        if p.startup_id in chosen_startups
        and p.split == "test"
        and p.label_source == "pending_llm"
        and not p.labeled
    }
    assert set(s1) == expected_all

    (tmp_path / "pairs.jsonl").write_text(
        "\n".join(p.model_dump_json() for p in pairs) + "\n", encoding="utf-8"
    )
    out_path = run_select(data_dir=tmp_path, seed=42, pilot_startups=3)
    assert out_path.exists()
    loaded = json.loads(out_path.read_text(encoding="utf-8"))
    assert loaded == s1
