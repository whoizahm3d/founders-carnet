"""Train and evaluate the offline re-ranker on finalized labeled pairs."""

from __future__ import annotations

import argparse
import json
import math
import random
from collections import Counter, defaultdict
from collections.abc import Sequence
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from ml.reranker.config import ARTIFACTS_DIR, FACTOR_KEYS, SEED
from ml.reranker.factors import combined_match_score
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.inspection import permutation_importance
from sklearn.linear_model import Ridge
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

FACTOR_COLS = list(FACTOR_KEYS)
CORE_NUM_COLS = [
    "cosine_similarity",
    "same_city",
    "team_size",
    "is_registered",
    "customer_count_log",
    "monthly_revenue_log",
]
TALENT_NUM_COLS = [
    "salary_fit",
    "work_mode_fit",
    "has_github",
    "years_experience",
]
CAT_COLS = ["candidate_type"]
CANDIDATE_TYPES = ("mentor", "investor", "talent")
BOOTSTRAP_RESAMPLES = 1000
MIN_STARTUPS_PER_SPLIT = 3
DEFAULT_CV_FOLDS = 5


def ndcg_at_k(
    grades: Sequence[int], scores: Sequence[float], k: int
) -> float | None:
    """Compute NDCG@k with graded gain 2^grade - 1, or None if ideal DCG is 0."""
    if not grades or k <= 0:
        return None
    order = sorted(
        range(len(grades)), key=lambda idx: (-float(scores[idx]), idx)
    )
    ranked = [int(grades[idx]) for idx in order[:k]]
    ideal = sorted((int(g) for g in grades), reverse=True)[:k]
    dcg = sum(
        ((2**rel) - 1) / math.log2(rank + 2) for rank, rel in enumerate(ranked)
    )
    idcg = sum(
        ((2**rel) - 1) / math.log2(rank + 2) for rank, rel in enumerate(ideal)
    )
    if idcg == 0.0:
        return None
    return dcg / idcg


def mrr_for_group(
    grades: Sequence[int], scores: Sequence[float], *, min_grade: int
) -> float | None:
    """Compute reciprocal rank of first item with grade >= min_grade, or None."""
    if not any(int(g) >= min_grade for g in grades):
        return None
    order = sorted(
        range(len(grades)), key=lambda idx: (-float(scores[idx]), idx)
    )
    for rank, idx in enumerate(order, start=1):
        if int(grades[idx]) >= min_grade:
            return 1.0 / rank
    return None


def _group_metrics(
    rows: list[dict[str, Any]], scores: Sequence[float]
) -> dict[tuple[str, str], dict[str, Any]]:
    grouped_indices: dict[tuple[str, str], list[int]] = defaultdict(list)
    for idx, row in enumerate(rows):
        key = (str(row["startup_id"]), str(row["candidate_type"]))
        grouped_indices[key].append(idx)

    per_group: dict[tuple[str, str], dict[str, Any]] = {}
    for key, idxs in sorted(grouped_indices.items()):
        g_grades = [int(rows[i]["label"]) for i in idxs]
        g_scores = [float(scores[i]) for i in idxs]
        per_group[key] = {
            "startup_id": key[0],
            "candidate_type": key[1],
            "ndcg@3": ndcg_at_k(g_grades, g_scores, 3),
            "ndcg@5": ndcg_at_k(g_grades, g_scores, 5),
            "mrr_ge2": mrr_for_group(g_grades, g_scores, min_grade=2),
            "mrr_ge1": mrr_for_group(g_grades, g_scores, min_grade=1),
        }
    return per_group


def _aggregate_group_metrics(
    groups: Sequence[dict[str, Any]],
) -> dict[str, Any]:
    if not groups:
        return {
            "num_groups": 0,
            "ndcg@3": None,
            "ndcg@5": None,
            "ndcg_groups_ranked": 0,
            "ndcg_groups_skipped": 0,
            "mrr_ge2": None,
            "mrr_ge2_skipped": 0,
            "mrr_ge1": None,
            "mrr_ge1_skipped": 0,
        }
    ndcg3_vals = [g["ndcg@3"] for g in groups if g["ndcg@3"] is not None]
    ndcg5_vals = [g["ndcg@5"] for g in groups if g["ndcg@5"] is not None]
    mrr2_vals = [g["mrr_ge2"] for g in groups if g["mrr_ge2"] is not None]
    mrr1_vals = [g["mrr_ge1"] for g in groups if g["mrr_ge1"] is not None]
    ndcg_ranked = len(ndcg5_vals)
    return {
        "num_groups": len(groups),
        "ndcg@3": (
            round(sum(ndcg3_vals) / len(ndcg3_vals), 6) if ndcg3_vals else None
        ),
        "ndcg@5": (
            round(sum(ndcg5_vals) / len(ndcg5_vals), 6) if ndcg5_vals else None
        ),
        "ndcg_groups_ranked": ndcg_ranked,
        "ndcg_groups_skipped": len(groups) - ndcg_ranked,
        "mrr_ge2": (
            round(sum(mrr2_vals) / len(mrr2_vals), 6) if mrr2_vals else None
        ),
        "mrr_ge2_skipped": len(groups) - len(mrr2_vals),
        "mrr_ge1": (
            round(sum(mrr1_vals) / len(mrr1_vals), 6) if mrr1_vals else None
        ),
        "mrr_ge1_skipped": len(groups) - len(mrr1_vals),
    }


def _bootstrap_ci_over_startups(
    per_group: dict[tuple[str, str], dict[str, Any]],
    *,
    seed: int = SEED,
    n_resamples: int = BOOTSTRAP_RESAMPLES,
) -> dict[str, list[float] | None]:
    by_startup: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for g in per_group.values():
        by_startup[g["startup_id"]].append(g)

    startup_ids = sorted(by_startup.keys())
    if len(startup_ids) < 2:
        return {
            "ndcg@3": None,
            "ndcg@5": None,
            "mrr_ge2": None,
            "mrr_ge1": None,
        }

    rng = np.random.default_rng(seed)
    samples: dict[str, list[float]] = {
        "ndcg@3": [],
        "ndcg@5": [],
        "mrr_ge2": [],
        "mrr_ge1": [],
    }
    n_startups = len(startup_ids)
    for _ in range(n_resamples):
        picked_idxs = rng.integers(0, n_startups, size=n_startups)
        boot_groups: list[dict[str, Any]] = []
        for idx in picked_idxs:
            boot_groups.extend(by_startup[startup_ids[int(idx)]])
        agg = _aggregate_group_metrics(boot_groups)
        for metric_key, metric_values in samples.items():
            val = agg[metric_key]
            if val is not None:
                metric_values.append(float(val))

    cis: dict[str, list[float] | None] = {}
    for metric_key, vals in samples.items():
        if not vals:
            cis[metric_key] = None
        else:
            lo, hi = np.percentile(vals, [2.5, 97.5])
            cis[metric_key] = [round(float(lo), 6), round(float(hi), 6)]
    return cis


def paired_bootstrap_differences(
    per_group_a: dict[tuple[str, str], dict[str, Any]],
    per_group_b: dict[tuple[str, str], dict[str, Any]],
    *,
    metrics: tuple[str, ...] = ("ndcg@3", "ndcg@5"),
    seed: int = SEED,
    n_resamples: int = BOOTSTRAP_RESAMPLES,
) -> dict[str, dict[str, Any]]:
    """Compute paired bootstrap differences (A minus B) over startups."""
    by_startup_a: dict[str, list[dict[str, Any]]] = defaultdict(list)
    by_startup_b: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for key, g_a in per_group_a.items():
        if key in per_group_b:
            by_startup_a[g_a["startup_id"]].append(g_a)
            by_startup_b[g_a["startup_id"]].append(per_group_b[key])

    startup_ids = sorted(by_startup_a.keys())
    if len(startup_ids) < 2:
        return {
            m: {"mean_diff": None, "ci_95": None, "share_positive": None}
            for m in metrics
        }

    rng = np.random.default_rng(seed)
    diffs_by_metric: dict[str, list[float]] = {m: [] for m in metrics}
    n_startups = len(startup_ids)

    for _ in range(n_resamples):
        picked_idxs = rng.integers(0, n_startups, size=n_startups)
        groups_a: list[dict[str, Any]] = []
        groups_b: list[dict[str, Any]] = []
        for idx in picked_idxs:
            sid = startup_ids[int(idx)]
            groups_a.extend(by_startup_a[sid])
            groups_b.extend(by_startup_b[sid])
        agg_a = _aggregate_group_metrics(groups_a)
        agg_b = _aggregate_group_metrics(groups_b)
        for m in metrics:
            va = agg_a[m]
            vb = agg_b[m]
            if va is not None and vb is not None:
                diffs_by_metric[m].append(float(va) - float(vb))

    out: dict[str, dict[str, Any]] = {}
    for m, diffs in diffs_by_metric.items():
        if not diffs:
            out[m] = {"mean_diff": None, "ci_95": None, "share_positive": None}
        else:
            lo, hi = np.percentile(diffs, [2.5, 97.5])
            out[m] = {
                "mean_diff": round(float(np.mean(diffs)), 6),
                "ci_95": [round(float(lo), 6), round(float(hi), 6)],
                "share_positive": round(
                    sum(1 for d in diffs if d > 0.0) / len(diffs), 6
                ),
            }
    return out


def _summarize_per_group(
    per_group: dict[tuple[str, str], dict[str, Any]],
    *,
    seed: int = SEED,
    with_ci: bool = False,
) -> dict[str, Any]:
    overall = _aggregate_group_metrics(list(per_group.values()))
    by_type = {
        c_type: _aggregate_group_metrics(
            [g for g in per_group.values() if g["candidate_type"] == c_type]
        )
        for c_type in CANDIDATE_TYPES
    }
    result: dict[str, Any] = {
        "overall": overall,
        "by_candidate_type": by_type,
    }
    if with_ci:
        result["bootstrap_95_ci_overall"] = _bootstrap_ci_over_startups(
            per_group, seed=seed
        )
    return result


def evaluate_predictions(
    rows: list[dict[str, Any]],
    scores: Sequence[float],
    *,
    seed: int = SEED,
    with_ci: bool = False,
) -> dict[str, Any]:
    """Evaluate predictions overall and per candidate_type with optional bootstrap CI."""
    per_group = _group_metrics(rows, scores)
    return _summarize_per_group(per_group, seed=seed, with_ci=with_ci)


def filter_eligible_rows(
    rows: list[dict[str, Any]],
    scores: Sequence[float] | None = None,
    *,
    eligible_only: bool = True,
) -> tuple[list[dict[str, Any]], list[float]]:
    """Drop hard_rule rows from evaluation when eligible_only is True."""
    if not eligible_only:
        return list(rows), [float(s) for s in scores] if scores is not None else []
    kept_rows: list[dict[str, Any]] = []
    kept_scores: list[float] = []
    for idx, row in enumerate(rows):
        if row.get("label_source") == "hard_rule":
            continue
        kept_rows.append(row)
        if scores is not None:
            kept_scores.append(float(scores[idx]))
    return kept_rows, kept_scores


def rows_to_dataframe(rows: list[dict[str, Any]]) -> pd.DataFrame:
    """Convert labeled pair dicts into a feature DataFrame."""
    records: list[dict[str, Any]] = []
    for row in rows:
        factors = row["factors"]
        is_talent = row["candidate_type"] == "talent"
        rec: dict[str, Any] = {
            "candidate_type": str(row["candidate_type"]),
            "cosine_similarity": float(row["cosine_similarity"]),
            "same_city": float(row["same_city"]),
            "team_size": float(row["team_size"]),
            "is_registered": float(bool(row["is_registered"])),
            "customer_count_log": float(row["customer_count_log"]),
            "monthly_revenue_log": float(row["monthly_revenue_log"]),
            "salary_fit": float(row["salary_fit"]) if is_talent else np.nan,
            "work_mode_fit": (
                float(row["work_mode_fit"]) if is_talent else np.nan
            ),
            "has_github": float(row["has_github"]) if is_talent else np.nan,
            "years_experience": (
                float(row["years_experience"]) if is_talent else np.nan
            ),
        }
        for key in FACTOR_COLS:
            rec[key] = float(factors[key])
        records.append(rec)
    return pd.DataFrame.from_records(records)


def build_pipeline(
    model_name: str, *, include_factors: bool = True, seed: int = SEED
) -> Pipeline:
    """Build an sklearn Pipeline with train-only preprocessing and estimator."""
    num_cols = list(CORE_NUM_COLS) + (list(FACTOR_COLS) if include_factors else [])
    talent_pipe = Pipeline(
        [
            (
                "imputer",
                SimpleImputer(
                    strategy="constant", fill_value=0.0, add_indicator=True
                ),
            ),
            ("scaler", StandardScaler()),
        ]
    )
    preprocessor = ColumnTransformer(
        transformers=[
            ("num", StandardScaler(), num_cols),
            ("talent", talent_pipe, TALENT_NUM_COLS),
            (
                "cat",
                OneHotEncoder(handle_unknown="ignore", sparse_output=False),
                CAT_COLS,
            ),
        ],
        remainder="drop",
    )
    if model_name == "ridge":
        estimator: Any = Ridge(random_state=seed)
    elif model_name == "hist_gb":
        estimator = HistGradientBoostingRegressor(random_state=seed)
    else:
        raise ValueError(f"Unknown model_name: {model_name}")
    return Pipeline([("preprocess", preprocessor), ("model", estimator)])


def _load_labeled_rows(labeled_path: Path) -> list[dict[str, Any]]:
    if not labeled_path.exists():
        raise FileNotFoundError(
            f"Labeled dataset not found: {labeled_path}. "
            "Run python -m ml.reranker.finalize first."
        )
    rows: list[dict[str, Any]] = []
    with labeled_path.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    if not rows:
        raise ValueError(f"Labeled dataset is empty: {labeled_path}")
    return rows


def _validate_splits(
    split_rows: dict[str, list[dict[str, Any]]],
) -> None:
    for split_name in ("train", "validation", "test"):
        rows = split_rows.get(split_name, [])
        startups = {str(r["startup_id"]) for r in rows}
        if len(startups) < MIN_STARTUPS_PER_SPLIT:
            raise ValueError(
                f"Split '{split_name}' has {len(startups)} startups; "
                f"at least {MIN_STARTUPS_PER_SPLIT} required."
            )


def _baseline_scores(
    rows: list[dict[str, Any]], *, seed: int
) -> dict[str, list[float]]:
    cosine_scores = [float(r["cosine_similarity"]) for r in rows]
    live_scores = [
        combined_match_score(float(r["cosine_similarity"]), r["factors"])[1]
        for r in rows
    ]
    rng = np.random.default_rng(seed)
    random_scores = rng.random(len(rows)).tolist()
    return {
        "cosine_only": cosine_scores,
        "live_score": live_scores,
        "random_order": random_scores,
    }


def make_startup_cv_folds(
    rows: list[dict[str, Any]], *, n_folds: int = DEFAULT_CV_FOLDS, seed: int = SEED
) -> list[tuple[list[dict[str, Any]], list[dict[str, Any]]]]:
    """Split pooled rows into n_folds disjoint startup-grouped train/test folds."""
    if n_folds < 2:
        raise ValueError("n_folds must be at least 2")
    startups = sorted({str(r["startup_id"]) for r in rows})
    if len(startups) < n_folds:
        raise ValueError(
            f"Need at least {n_folds} startups for {n_folds}-fold CV; got {len(startups)}"
        )
    rng = random.Random(seed)
    rng.shuffle(startups)
    fold_by_startup = {sid: idx % n_folds for idx, sid in enumerate(startups)}

    folds: list[tuple[list[dict[str, Any]], list[dict[str, Any]]]] = []
    for fold_idx in range(n_folds):
        train_fold = [
            r for r in rows if fold_by_startup[str(r["startup_id"])] != fold_idx
        ]
        test_fold = [
            r for r in rows if fold_by_startup[str(r["startup_id"])] == fold_idx
        ]
        folds.append((train_fold, test_fold))
    return folds


def run_grouped_cv(
    all_rows: list[dict[str, Any]],
    *,
    model_name: str,
    n_folds: int = DEFAULT_CV_FOLDS,
    eligible_only: bool = True,
    artifacts_dir: Path = ARTIFACTS_DIR,
    seed: int = SEED,
) -> dict[str, Any]:
    """Run startup-grouped CV for the chosen model and baselines."""
    folds = make_startup_cv_folds(all_rows, n_folds=n_folds, seed=seed)
    systems = (model_name, "live_score", "cosine_only", "random_order")
    pooled_groups: dict[str, dict[tuple[str, str], dict[str, Any]]] = {
        sys_name: {} for sys_name in systems
    }
    pairs_before = 0
    pairs_after = 0

    for fold_idx, (fold_train, fold_test) in enumerate(folds):
        X_train = rows_to_dataframe(fold_train)
        y_train = np.asarray([int(r["label"]) for r in fold_train], dtype=float)
        X_test = rows_to_dataframe(fold_test)

        pipe = build_pipeline(model_name, include_factors=True, seed=seed)
        pipe.fit(X_train, y_train)

        raw_scores: dict[str, Sequence[float]] = {
            model_name: pipe.predict(X_test),
            **_baseline_scores(fold_test, seed=seed + fold_idx + 1),
        }
        pairs_before += len(fold_test)

        for sys_name in systems:
            eval_rows, eval_scores = filter_eligible_rows(
                fold_test, raw_scores[sys_name], eligible_only=eligible_only
            )
            if sys_name == model_name:
                pairs_after += len(eval_rows)
            pooled_groups[sys_name].update(_group_metrics(eval_rows, eval_scores))

    cv_results = {
        sys_name: _summarize_per_group(
            pooled_groups[sys_name], seed=seed, with_ci=True
        )
        for sys_name in systems
    }
    paired_diffs = {
        f"{model_name}_minus_live_score": paired_bootstrap_differences(
            pooled_groups[model_name],
            pooled_groups["live_score"],
            seed=seed,
        ),
        f"{model_name}_minus_cosine_only": paired_bootstrap_differences(
            pooled_groups[model_name],
            pooled_groups["cosine_only"],
            seed=seed,
        ),
    }

    output = {
        "seed": seed,
        "n_folds": n_folds,
        "model_name": model_name,
        "eligible_only": eligible_only,
        "pair_counts_before_filter": pairs_before,
        "pair_counts_after_filter": pairs_after,
        "results": cv_results,
        "paired_differences": paired_diffs,
    }
    artifacts_dir.mkdir(parents=True, exist_ok=True)
    cv_path = artifacts_dir / "reranker_cv_results.json"
    cv_path.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
    _print_cv_table(output, cv_path)
    return output


def _print_cv_table(cv_output: dict[str, Any], cv_path: Path) -> None:
    print(f"\nGrouped {cv_output['n_folds']}-fold CV results ({cv_path}):")
    print(
        f"{'System':<22} | {'NDCG@3':>8} | {'NDCG@5':>8} | {'MRR>=2':>8} | {'MRR>=1':>8}"
    )
    print("-" * 64)
    for name, metrics in cv_output["results"].items():
        ov = metrics["overall"]
        n3 = f"{ov['ndcg@3']:.4f}" if ov["ndcg@3"] is not None else "null"
        n5 = f"{ov['ndcg@5']:.4f}" if ov["ndcg@5"] is not None else "null"
        m2 = f"{ov['mrr_ge2']:.4f}" if ov["mrr_ge2"] is not None else "null"
        m1 = f"{ov['mrr_ge1']:.4f}" if ov["mrr_ge1"] is not None else "null"
        print(f"{name:<22} | {n3:>8} | {n5:>8} | {m2:>8} | {m1:>8}")


def _print_results_table(results: dict[str, Any]) -> None:
    print("\nValidation comparison (chosen by NDCG@5):")
    for name, metrics in results["validation_comparison"].items():
        ov = metrics["overall"]
        print(
            f"  {name:<16} NDCG@5={ov['ndcg@5']} NDCG@3={ov['ndcg@3']} "
            f"MRR>=2={ov['mrr_ge2']} MRR>=1={ov['mrr_ge1']}"
        )
    print(f"LightGBM: {results['lightgbm_status']}")
    print(f"Chosen model: {results['chosen_model_name']}")
    print(
        f"Test eligible_only={results['eligible_only']} "
        f"(pairs {results['test_pair_counts_before_filter']} -> "
        f"{results['test_pair_counts_after_filter']})"
    )
    print("\nTest split results:")
    print(
        f"{'System':<22} | {'NDCG@3':>8} | {'NDCG@5':>8} | {'MRR>=2':>8} | {'MRR>=1':>8}"
    )
    print("-" * 64)
    for name, metrics in results["test_results"].items():
        ov = metrics["overall"]
        n3 = f"{ov['ndcg@3']:.4f}" if ov["ndcg@3"] is not None else "null"
        n5 = f"{ov['ndcg@5']:.4f}" if ov["ndcg@5"] is not None else "null"
        m2 = f"{ov['mrr_ge2']:.4f}" if ov["mrr_ge2"] is not None else "null"
        m1 = f"{ov['mrr_ge1']:.4f}" if ov["mrr_ge1"] is not None else "null"
        print(f"{name:<22} | {n3:>8} | {n5:>8} | {m2:>8} | {m1:>8}")


def train_and_evaluate(
    *,
    labeled_path: Path | None = None,
    artifacts_dir: Path = ARTIFACTS_DIR,
    seed: int = SEED,
    eligible_only: bool = True,
    cv_folds: int = DEFAULT_CV_FOLDS,
) -> dict[str, Any]:
    """Train candidate models, pick best on validation, and evaluate once on test."""
    resolved_labeled = labeled_path or (
        artifacts_dir / "reranker_pairs_labeled.jsonl"
    )
    all_rows = _load_labeled_rows(resolved_labeled)

    split_rows: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in all_rows:
        split_rows[str(row["split"])].append(row)
    _validate_splits(split_rows)

    train_rows = split_rows["train"]
    val_rows = split_rows["validation"]
    test_rows = split_rows["test"]

    X_train = rows_to_dataframe(train_rows)
    y_train = np.asarray([int(r["label"]) for r in train_rows], dtype=float)
    X_val = rows_to_dataframe(val_rows)
    y_val = np.asarray([int(r["label"]) for r in val_rows], dtype=float)
    X_test = rows_to_dataframe(test_rows)

    candidate_models = ("ridge", "hist_gb")
    fitted_models: dict[str, Pipeline] = {}
    val_comparison: dict[str, Any] = {}

    for model_name in candidate_models:
        pipe = build_pipeline(model_name, include_factors=True, seed=seed)
        pipe.fit(X_train, y_train)
        fitted_models[model_name] = pipe
        val_preds = pipe.predict(X_val)
        val_comparison[model_name] = evaluate_predictions(val_rows, val_preds)

    chosen_model_name = max(
        candidate_models,
        key=lambda m: float(val_comparison[m]["overall"]["ndcg@5"] or 0.0),
    )
    chosen_pipeline = fitted_models[chosen_model_name]

    perm = permutation_importance(
        chosen_pipeline,
        X_val,
        y_val,
        n_repeats=10,
        random_state=seed,
        scoring="neg_mean_squared_error",
    )
    feature_names = list(X_val.columns)
    importances = sorted(
        [
            {
                "feature": feature_names[i],
                "importance_mean": round(float(perm.importances_mean[i]), 6),
                "importance_std": round(float(perm.importances_std[i]), 6),
            }
            for i in range(len(feature_names))
        ],
        key=lambda item: -item["importance_mean"],
    )

    ablation_pipe = build_pipeline(
        chosen_model_name, include_factors=False, seed=seed
    )
    ablation_pipe.fit(X_train, y_train)

    raw_test_scores: dict[str, Sequence[float]] = {
        chosen_model_name: chosen_pipeline.predict(X_test),
        f"{chosen_model_name}_no_factors": ablation_pipe.predict(X_test),
        **_baseline_scores(test_rows, seed=seed),
    }

    eval_test_rows, _ = filter_eligible_rows(
        test_rows, eligible_only=eligible_only
    )
    test_per_group: dict[str, dict[tuple[str, str], dict[str, Any]]] = {}
    test_results: dict[str, Any] = {}
    for sys_name, sys_scores in raw_test_scores.items():
        filtered_rows, filtered_scores = filter_eligible_rows(
            test_rows, sys_scores, eligible_only=eligible_only
        )
        per_group = _group_metrics(filtered_rows, filtered_scores)
        test_per_group[sys_name] = per_group
        test_results[sys_name] = _summarize_per_group(
            per_group, seed=seed, with_ci=True
        )

    paired_diffs = {
        f"{chosen_model_name}_minus_live_score": paired_bootstrap_differences(
            test_per_group[chosen_model_name],
            test_per_group["live_score"],
            seed=seed,
        ),
        f"{chosen_model_name}_minus_cosine_only": paired_bootstrap_differences(
            test_per_group[chosen_model_name],
            test_per_group["cosine_only"],
            seed=seed,
        ),
    }

    test_group_counts = Counter(str(r["candidate_type"]) for r in eval_test_rows)
    test_distinct_groups = {
        c_type: len(
            {
                (str(r["startup_id"]), str(r["candidate_type"]))
                for r in eval_test_rows
                if r["candidate_type"] == c_type
            }
        )
        for c_type in CANDIDATE_TYPES
    }
    test_grades = Counter(int(r["label"]) for r in eval_test_rows)

    results = {
        "seed": seed,
        "lightgbm_status": "skipped: lightgbm is not in ml/requirements.txt",
        "eligible_only": eligible_only,
        "test_pair_counts_before_filter": len(test_rows),
        "test_pair_counts_after_filter": len(eval_test_rows),
        "validation_comparison": val_comparison,
        "chosen_model_name": chosen_model_name,
        "test_results": test_results,
        "paired_differences": paired_diffs,
        "test_pair_counts_by_type": dict(sorted(test_group_counts.items())),
        "test_group_counts_by_type": test_distinct_groups,
        "test_grade_distribution": {str(g): test_grades[g] for g in range(4)},
        "feature_importances": importances,
    }

    artifacts_dir.mkdir(parents=True, exist_ok=True)
    model_path = artifacts_dir / "reranker_model.joblib"
    results_path = artifacts_dir / "reranker_results.json"
    joblib.dump(chosen_pipeline, model_path)
    results_path.write_text(
        json.dumps(results, indent=2) + "\n", encoding="utf-8"
    )
    _print_results_table(results)
    print(f"\nSaved model to {model_path} and results to {results_path}")

    if cv_folds >= 2:
        run_grouped_cv(
            all_rows,
            model_name=chosen_model_name,
            n_folds=cv_folds,
            eligible_only=eligible_only,
            artifacts_dir=artifacts_dir,
            seed=seed,
        )

    return results


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Train and evaluate the offline re-ranker model."
    )
    parser.add_argument("--labeled-path", type=Path, default=None)
    parser.add_argument("--artifacts-dir", type=Path, default=ARTIFACTS_DIR)
    parser.add_argument("--seed", type=int, default=SEED)
    parser.add_argument(
        "--eligible-only",
        action=argparse.BooleanOptionalAction,
        default=True,
        help="Drop hard_rule grade 0 pairs from test evaluation (default: True).",
    )
    parser.add_argument(
        "--cv",
        type=int,
        default=DEFAULT_CV_FOLDS,
        help="Number of startup-grouped CV folds (0 to skip, default: 5).",
    )
    args = parser.parse_args()
    train_and_evaluate(
        labeled_path=args.labeled_path,
        artifacts_dir=args.artifacts_dir,
        seed=args.seed,
        eligible_only=args.eligible_only,
        cv_folds=args.cv,
    )


if __name__ == "__main__":
    main()
