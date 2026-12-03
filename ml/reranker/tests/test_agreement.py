"""Offline tests for ml.reranker.agreement."""

import json
from pathlib import Path

from ml.reranker.agreement import (
    compute_agreement,
    compute_pair_metrics,
    quadratic_weighted_kappa,
    write_disagreements_report,
)
from ml.reranker.build_pairs import run_build_pairs
from ml.reranker.embed_pairs import embed_and_score_pairs
from ml.reranker.generate_profiles import (
    generate_candidates,
    generate_startups,
    write_profiles,
)


def test_quadratic_weighted_kappa_and_pair_metrics():
    assert quadratic_weighted_kappa([0, 1, 2, 3], [0, 1, 2, 3]) == 1.0
    assert quadratic_weighted_kappa([2, 2, 2], [2, 2, 2]) is None

    metrics = compute_pair_metrics([0, 1, 2, 3, 2], [0, 2, 2, 3, 1])
    assert metrics["count"] == 5
    assert metrics["exact_agreement"] == 0.6
    assert metrics["within_one_agreement"] == 1.0
    assert metrics["quadratic_weighted_kappa"] is not None
    assert metrics["spearman"] is not None


def test_compute_agreement_pilot_gate(tmp_path: Path):
    from ml.reranker.build_pairs import build_pairs

    startups = generate_startups(count=20, seed=42)
    candidates = generate_candidates(
        num_mentors=20, num_investors=20, num_talent=25, seed=42
    )
    pairs, _ = build_pairs(startups, candidates, seed=42)
    (tmp_path / "pairs.jsonl").write_text(
        "\n".join(p.model_dump_json() for p in pairs) + "\n", encoding="utf-8"
    )

    test_pending = [
        p for p in pairs if p.split == "test" and p.label_source == "pending_llm"
    ]
    mentor_pilot = [p.pair_id for p in test_pending if p.candidate_type == "mentor"][:12]
    (tmp_path / "pilot_pairs.json").write_text(
        json.dumps(mentor_pilot), encoding="utf-8"
    )

    p_lines = []
    s_lines = []
    for idx, pid in enumerate(mentor_pilot):
        grade = idx % 4
        p_lines.append(json.dumps({"pair_id": pid, "grade": grade}))
        s_lines.append(json.dumps({"pair_id": pid, "grade": grade}))
    (tmp_path / "labels_primary.jsonl").write_text(
        "\n".join(p_lines) + "\n", encoding="utf-8"
    )
    (tmp_path / "labels_second.jsonl").write_text(
        "\n".join(s_lines) + "\n", encoding="utf-8"
    )

    artifacts_dir = tmp_path / "artifacts"
    report = compute_agreement(data_dir=tmp_path, artifacts_dir=artifacts_dir)
    assert (artifacts_dir / "label_agreement.json").exists()
    assert report["pilot_gate"]["passes_gate"] is True
    assert report["overall"]["quadratic_weighted_kappa"] == 1.0


class _FakeEncoder:
    def encode(self, texts):
        return [[0.6, 0.8] for _ in texts]


def test_write_disagreements_report_groups_and_sorts(tmp_path: Path):
    write_profiles(output_dir=tmp_path, seed=42)
    pairs_path, _ = run_build_pairs(data_dir=tmp_path, seed=42)
    embed_and_score_pairs(
        data_dir=tmp_path, model_name="fake-e5", encoder=_FakeEncoder()
    )

    rows = [
        json.loads(line)
        for line in pairs_path.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    pending = [r for r in rows if r["label_source"] == "pending_llm"]
    by_type = {}
    for c_type in ("talent", "mentor", "investor"):
        by_type[c_type] = next(r for r in pending if r["candidate_type"] == c_type)
    agree_pair = next(
        r
        for r in pending
        if r["pair_id"] not in {v["pair_id"] for v in by_type.values()}
    )

    pilot_ids = [by_type[t]["pair_id"] for t in ("investor", "mentor", "talent")] + [
        agree_pair["pair_id"]
    ]
    (tmp_path / "pilot_pairs.json").write_text(
        json.dumps(pilot_ids), encoding="utf-8"
    )

    p_rows = []
    s_rows = []
    for c_type in ("investor", "mentor", "talent"):
        pid = by_type[c_type]["pair_id"]
        p_rows.append(
            json.dumps({"pair_id": pid, "grade": 2, "reason": "Primary reason."})
        )
        s_rows.append(
            json.dumps({"pair_id": pid, "grade": 1, "reason": "Second reason."})
        )
    p_rows.append(
        json.dumps(
            {"pair_id": agree_pair["pair_id"], "grade": 2, "reason": "Same."}
        )
    )
    s_rows.append(
        json.dumps(
            {"pair_id": agree_pair["pair_id"], "grade": 2, "reason": "Same."}
        )
    )

    (tmp_path / "labels_primary.jsonl").write_text(
        "\n".join(p_rows) + "\n", encoding="utf-8"
    )
    (tmp_path / "labels_second.jsonl").write_text(
        "\n".join(s_rows) + "\n", encoding="utf-8"
    )

    artifacts_dir = tmp_path / "artifacts"
    out_path = write_disagreements_report(
        data_dir=tmp_path, artifacts_dir=artifacts_dir
    )
    assert out_path.exists()
    content = out_path.read_text(encoding="utf-8")

    assert "Total disagreements: 3" in content
    assert agree_pair["pair_id"] not in content
    assert "salary_fit:" in content
    assert "work_mode_fit:" in content
    assert "cosine_similarity: 1.0" in content
    assert "Primary grade: 2 | Reason: Primary reason." in content
    assert "Second grade: 1 | Reason: Second reason." in content
    assert "Startup profile:" in content
    assert "\u2014" not in content
    assert "\u2013" not in content

    # Verify order: Talent before Mentor before Investor.
    assert content.index("## Talent (1)") < content.index("## Mentor (1)")
    assert content.index("## Mentor (1)") < content.index("## Investor (1)")
