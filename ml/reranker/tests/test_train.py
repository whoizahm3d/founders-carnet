"""Offline tests for ml.reranker.train."""

import json
import math
from pathlib import Path

import pytest
from ml.reranker.train import (
    evaluate_predictions,
    filter_eligible_rows,
    make_startup_cv_folds,
    mrr_for_group,
    ndcg_at_k,
    paired_bootstrap_differences,
    train_and_evaluate,
)


def test_ndcg_and_mrr_known_rankings():
    # Predicted order by scores [0.9, 0.5, 0.1] -> grades [1, 3, 0].
    # Ideal order -> grades [3, 1, 0].
    grades = [1, 3, 0]
    scores = [0.9, 0.5, 0.1]

    dcg3 = (2**1 - 1) / math.log2(2) + (2**3 - 1) / math.log2(3)
    idcg3 = (2**3 - 1) / math.log2(2) + (2**1 - 1) / math.log2(3)
    assert ndcg_at_k(grades, scores, 3) == pytest.approx(dcg3 / idcg3)
    assert ndcg_at_k([0, 0, 0], [0.9, 0.5, 0.1], 3) is None

    # MRR: first grade >= 2 is at rank 2 -> 0.5; first grade >= 1 is at rank 1 -> 1.0.
    assert mrr_for_group(grades, scores, min_grade=2) == 0.5
    assert mrr_for_group(grades, scores, min_grade=1) == 1.0
    assert mrr_for_group([1, 0, 0], scores, min_grade=2) is None


def test_empty_group_ndcg_aggregation():
    rows = [
        {"startup_id": "S1", "candidate_type": "mentor", "label": 0},
        {"startup_id": "S1", "candidate_type": "mentor", "label": 0},
        {"startup_id": "S2", "candidate_type": "mentor", "label": 2},
        {"startup_id": "S2", "candidate_type": "mentor", "label": 0},
    ]
    res = evaluate_predictions(rows, [0.9, 0.1, 0.9, 0.1])
    ov = res["overall"]
    assert ov["num_groups"] == 2
    assert ov["ndcg_groups_ranked"] == 1
    assert ov["ndcg_groups_skipped"] == 1
    assert ov["ndcg@5"] == 1.0


def test_paired_bootstrap_identical_systems_zero_diff():
    rows = [
        {"startup_id": "S1", "candidate_type": "mentor", "label": 3},
        {"startup_id": "S1", "candidate_type": "mentor", "label": 1},
        {"startup_id": "S2", "candidate_type": "mentor", "label": 2},
        {"startup_id": "S2", "candidate_type": "mentor", "label": 0},
    ]
    from ml.reranker.train import _group_metrics

    g = _group_metrics(rows, [0.9, 0.2, 0.8, 0.1])
    diffs = paired_bootstrap_differences(g, g, seed=42, n_resamples=50)
    for m in ("ndcg@3", "ndcg@5"):
        assert diffs[m]["mean_diff"] == 0.0
        assert diffs[m]["ci_95"] == [0.0, 0.0]
        assert diffs[m]["share_positive"] == 0.0


def test_train_fails_on_missing_or_small_splits(tmp_path: Path):
    with pytest.raises(FileNotFoundError):
        train_and_evaluate(
            labeled_path=tmp_path / "missing.jsonl",
            artifacts_dir=tmp_path / "artifacts",
        )

    small_path = tmp_path / "small.jsonl"
    row = {
        "pair_id": "S0001__M0001",
        "split": "train",
        "startup_id": "S0001",
        "candidate_id": "M0001",
        "candidate_type": "mentor",
        "label": 2,
        "cosine_similarity": 0.7,
        "same_city": 1,
        "team_size": 4,
        "is_registered": True,
        "customer_count_log": 2.0,
        "monthly_revenue_log": 10.0,
        "salary_fit": 0.0,
        "work_mode_fit": 0.0,
        "has_github": 0,
        "years_experience": 0,
        "factors": {
            "sector_fit": 1.0,
            "stage_fit": 1.0,
            "skill_overlap": 0.5,
            "availability_fit": 1.0,
            "ticket_fit": 1.0,
        },
    }
    small_path.write_text(json.dumps(row) + "\n", encoding="utf-8")
    with pytest.raises(ValueError, match="at least 3 required"):
        train_and_evaluate(
            labeled_path=small_path, artifacts_dir=tmp_path / "artifacts"
        )


def _make_fake_labeled_rows(*, flip_test_labels: bool = False) -> list[dict]:
    rows: list[dict] = []
    splits = {
        "train": ["S001", "S002", "S003", "S004"],
        "validation": ["S005", "S006", "S007"],
        "test": ["S008", "S009", "S010"],
    }
    for split, sids in splits.items():
        for sid in sids:
            for c_type in ("mentor", "investor", "talent"):
                for idx in range(4):
                    sector = 1.0 if idx < 2 else 0.0
                    skill = round(0.8 - 0.2 * idx, 2)
                    cos = round(0.85 - 0.15 * idx, 4)
                    label = 3 if idx == 0 else (2 if idx == 1 else (1 if idx == 2 else 0))
                    if split == "test" and flip_test_labels:
                        label = 3 - label
                    rows.append(
                        {
                            "pair_id": f"{sid}__{c_type[0].upper()}{idx:03d}",
                            "split": split,
                            "startup_id": sid,
                            "candidate_id": f"{c_type[0].upper()}{idx:03d}",
                            "candidate_type": c_type,
                            "label": label,
                            "label_source": "hard_rule" if label == 0 else "primary",
                            "cosine_similarity": cos,
                            "same_city": 1 if idx % 2 == 0 else 0,
                            "team_size": 5,
                            "is_registered": True,
                            "customer_count_log": 2.3,
                            "monthly_revenue_log": 11.0,
                            "salary_fit": 1.0 if c_type == "talent" and idx < 2 else 0.0,
                            "work_mode_fit": 1.0 if c_type == "talent" else 0.0,
                            "has_github": 1 if c_type == "talent" else 0,
                            "years_experience": 4 if c_type == "talent" else 0,
                            "factors": {
                                "sector_fit": sector,
                                "stage_fit": 1.0 if idx < 3 else 0.0,
                                "skill_overlap": skill,
                                "availability_fit": 1.0,
                                "ticket_fit": 1.0,
                            },
                        }
                    )
    return rows


def test_train_and_evaluate_and_model_selection_ignores_test(tmp_path: Path):
    labeled_a = tmp_path / "labeled_a.jsonl"
    labeled_a.write_text(
        "\n".join(json.dumps(r) for r in _make_fake_labeled_rows(flip_test_labels=False))
        + "\n",
        encoding="utf-8",
    )
    art_a = tmp_path / "art_a"
    res_a = train_and_evaluate(
        labeled_path=labeled_a, artifacts_dir=art_a, seed=42
    )

    assert (art_a / "reranker_results.json").exists()
    assert (art_a / "reranker_model.joblib").exists()
    assert "lightgbm" in res_a["lightgbm_status"].lower()
    chosen = res_a["chosen_model_name"]
    assert chosen in ("ridge", "hist_gb")
    assert set(res_a["test_results"].keys()) == {
        chosen,
        f"{chosen}_no_factors",
        "cosine_only",
        "live_score",
        "random_order",
    }
    assert res_a["feature_importances"]
    assert res_a["test_results"][chosen]["bootstrap_95_ci_overall"]["ndcg@5"] is not None

    # Flipping test labels must not change validation comparison or chosen model.
    labeled_b = tmp_path / "labeled_b.jsonl"
    labeled_b.write_text(
        "\n".join(json.dumps(r) for r in _make_fake_labeled_rows(flip_test_labels=True))
        + "\n",
        encoding="utf-8",
    )
    art_b = tmp_path / "art_b"
    res_b = train_and_evaluate(
        labeled_path=labeled_b, artifacts_dir=art_b, seed=42
    )
    assert res_b["chosen_model_name"] == chosen
    assert res_b["validation_comparison"] == res_a["validation_comparison"]
    assert (art_a / "reranker_cv_results.json").exists()
    assert res_a["eligible_only"] is True
    assert res_a["test_pair_counts_before_filter"] > res_a["test_pair_counts_after_filter"]
    assert f"{chosen}_minus_live_score" in res_a["paired_differences"]
    assert f"{chosen}_minus_cosine_only" in res_a["paired_differences"]


def test_eligible_only_and_cv_startup_disjointness():
    rows = _make_fake_labeled_rows()
    kept_rows, kept_scores = filter_eligible_rows(
        rows, list(range(len(rows))), eligible_only=True
    )
    assert all(r["label_source"] != "hard_rule" for r in kept_rows)
    assert len(kept_rows) < len(rows)
    assert len(kept_rows) == len(kept_scores)

    folds = make_startup_cv_folds(rows, n_folds=5, seed=42)
    assert len(folds) == 5
    seen_test_startups: set[str] = set()
    for train_fold, test_fold in folds:
        train_sids = {r["startup_id"] for r in train_fold}
        test_sids = {r["startup_id"] for r in test_fold}
        assert not (train_sids & test_sids)
        seen_test_startups |= test_sids
    assert seen_test_startups == {r["startup_id"] for r in rows}
