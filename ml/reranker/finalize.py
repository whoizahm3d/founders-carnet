"""Finalize labeled re-ranker dataset, summary statistics, and manifest."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

from ml.reranker.config import ARTIFACTS_DIR, DATA_DIR, RUBRIC_VERSION, SEED


def _file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _git_commit() -> str:
    try:
        proc = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            timeout=5,
            check=True,
        )
        commit = proc.stdout.strip()
        return commit or "unknown"
    except Exception:
        return "unknown"


def _load_jsonl_dicts(path: Path) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if line:
                rows.append(json.loads(line))
    return rows


def _count_unresolved_failed_batches(raw_path: Path) -> int:
    if not raw_path.exists():
        return 0
    latest: dict[str, str] = {}
    for row in _load_jsonl_dicts(raw_path):
        latest[str(row["batch_id"])] = str(row.get("status", ""))
    return sum(1 for status in latest.values() if status == "failed")


def _summarize_raw_calls(raw_path: Path) -> tuple[int, list[str], str | None, str | None]:
    if not raw_path.exists():
        return 0, [], None, None
    rows = _load_jsonl_dicts(raw_path)
    models = sorted({str(r["model"]) for r in rows if r.get("model")})
    timestamps = sorted(str(r["timestamp"]) for r in rows if r.get("timestamp"))
    return (
        len(rows),
        models,
        timestamps[0] if timestamps else None,
        timestamps[-1] if timestamps else None,
    )


def finalize_dataset(
    *,
    data_dir: Path = DATA_DIR,
    artifacts_dir: Path = ARTIFACTS_DIR,
    seed: int = SEED,
) -> tuple[Path, Path, Path]:
    """Build artifacts/reranker_pairs_labeled.jsonl, dataset_summary.json, and manifest.json."""
    scored_path = data_dir / "pairs_scored.jsonl"
    if not scored_path.exists():
        raise FileNotFoundError(
            f"{scored_path} not found. Run python -m ml.reranker.embed_pairs first."
        )

    scored_rows = _load_jsonl_dicts(scored_path)
    primary_rows = (
        _load_jsonl_dicts(data_dir / "labels_primary.jsonl")
        if (data_dir / "labels_primary.jsonl").exists()
        else []
    )
    primary_by_id = {str(r["pair_id"]): r for r in primary_rows}

    second_rows = (
        _load_jsonl_dicts(data_dir / "labels_second.jsonl")
        if (data_dir / "labels_second.jsonl").exists()
        else []
    )

    pilot_path = data_dir / "pilot_pairs.json"
    pilot_ids: set[str] = set()
    if pilot_path.exists():
        pilot_ids = {
            str(pid) for pid in json.loads(pilot_path.read_text(encoding="utf-8"))
        }

    primary_failed = _count_unresolved_failed_batches(
        data_dir / "labels_primary_raw.jsonl"
    )
    second_failed = _count_unresolved_failed_batches(
        data_dir / "labels_second_raw.jsonl"
    )

    missing_pending = [
        str(r["pair_id"])
        for r in scored_rows
        if r.get("label_source") == "pending_llm"
        and str(r["pair_id"]) not in primary_by_id
    ]

    if missing_pending or primary_failed > 0 or second_failed > 0:
        raise RuntimeError(
            "Cannot finalize dataset: "
            f"missing_pending_labels={len(missing_pending)}, "
            f"primary_failed_batches={primary_failed}, "
            f"second_failed_batches={second_failed}"
        )

    artifacts_dir.mkdir(parents=True, exist_ok=True)
    labeled_path = artifacts_dir / "reranker_pairs_labeled.jsonl"
    summary_path = artifacts_dir / "dataset_summary.json"
    manifest_path = artifacts_dir / "manifest.json"

    final_rows: list[dict[str, Any]] = []
    split_counts: Counter[str] = Counter()
    type_counts: Counter[str] = Counter()
    label_counts: Counter[int] = Counter()
    pending_grade_counts: Counter[int] = Counter()
    startups_by_split: dict[str, set[str]] = defaultdict(set)
    group_labels: dict[tuple[str, str], set[int]] = defaultdict(set)
    hard_rule_count = 0
    primary_count = 0

    for row in scored_rows:
        pair_id = str(row["pair_id"])
        is_hard = row.get("label_source") == "hard_rule"
        if is_hard:
            final_label = int(row["label"])
            final_source = "hard_rule"
            final_reason = str(row.get("label_reason") or "hard_rule")
            hard_rule_count += 1
        else:
            p_row = primary_by_id[pair_id]
            final_label = int(p_row["grade"])
            final_source = "primary"
            final_reason = str(p_row["reason"])
            primary_count += 1
            pending_grade_counts[final_label] += 1

        out_row = {
            "pair_id": pair_id,
            "split": row["split"],
            "startup_id": row["startup_id"],
            "candidate_id": row["candidate_id"],
            "candidate_type": row["candidate_type"],
            "rubric_version": row.get("rubric_version", RUBRIC_VERSION),
            "label": final_label,
            "label_source": final_source,
            "label_reason": final_reason,
            "is_pilot": pair_id in pilot_ids,
            "cosine_similarity": row["cosine_similarity"],
            "embedding_model": row["embedding_model"],
            "factors": row["factors"],
            "same_city": row["same_city"],
            "team_size": row["team_size"],
            "is_registered": row["is_registered"],
            "customer_count_log": row["customer_count_log"],
            "monthly_revenue_log": row["monthly_revenue_log"],
            "salary_fit": row["salary_fit"],
            "work_mode_fit": row["work_mode_fit"],
            "has_github": row["has_github"],
            "years_experience": row["years_experience"],
        }
        final_rows.append(out_row)

        split_counts[str(out_row["split"])] += 1
        type_counts[str(out_row["candidate_type"])] += 1
        label_counts[final_label] += 1
        startups_by_split[str(out_row["split"])].add(str(out_row["startup_id"]))
        group_labels[(str(out_row["startup_id"]), str(out_row["candidate_type"]))].add(
            final_label
        )

    with labeled_path.open("w", encoding="utf-8") as handle:
        for out_row in final_rows:
            handle.write(json.dumps(out_row) + "\n")

    total = len(final_rows)
    low_variance_groups = sum(
        1 for labels_set in group_labels.values() if len(labels_set) < 2
    )
    summary = {
        "total_pairs": total,
        "counts_by_split": dict(sorted(split_counts.items())),
        "counts_by_candidate_type": dict(sorted(type_counts.items())),
        "counts_by_label": {str(g): label_counts[g] for g in range(4)},
        "hard_rule_share": round(hard_rule_count / total, 6) if total else 0.0,
        "pending_label_grade_share": {
            str(g): (
                round(pending_grade_counts[g] / primary_count, 6)
                if primary_count
                else 0.0
            )
            for g in range(4)
        },
        "startups_per_split": {
            s: len(ids) for s, ids in sorted(startups_by_split.items())
        },
        "groups_with_fewer_than_2_distinct_labels": low_variance_groups,
        "total_groups": len(group_labels),
    }
    summary_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(f"Dataset summary: {json.dumps(summary, indent=2)}")

    p_calls, p_models, p_min_ts, p_max_ts = _summarize_raw_calls(
        data_dir / "labels_primary_raw.jsonl"
    )
    s_calls, s_models, s_min_ts, s_max_ts = _summarize_raw_calls(
        data_dir / "labels_second_raw.jsonl"
    )
    if not p_models and primary_rows:
        p_models = sorted({str(r["model"]) for r in primary_rows if r.get("model")})
    if not s_models and second_rows:
        s_models = sorted({str(r["model"]) for r in second_rows if r.get("model")})

    all_ts = [ts for ts in (p_min_ts, p_max_ts, s_min_ts, s_max_ts) if ts is not None]
    if not all_ts:
        all_ts = sorted(
            str(r["timestamp"])
            for r in (primary_rows + second_rows)
            if r.get("timestamp")
        )

    embedding_models = sorted({str(r["embedding_model"]) for r in final_rows})
    artifact_hashes: dict[str, str] = {
        labeled_path.name: _file_sha256(labeled_path),
        summary_path.name: _file_sha256(summary_path),
    }
    agreement_path = artifacts_dir / "label_agreement.json"
    if agreement_path.exists():
        artifact_hashes[agreement_path.name] = _file_sha256(agreement_path)

    manifest = {
        "dataset_name": "founders_carnet_reranker_study_v1",
        "rubric_version": RUBRIC_VERSION,
        "seed": seed,
        "generator_git_commit": _git_commit(),
        "embedding_model": embedding_models[0] if len(embedding_models) == 1 else embedding_models,
        "labelers": {
            "primary": p_models,
            "second": s_models,
        },
        "num_calls": {
            "primary": p_calls,
            "second": s_calls,
        },
        "labeling_date_range": {
            "min": min(all_ts) if all_ts else None,
            "max": max(all_ts) if all_ts else None,
        },
        "artifacts_sha256": artifact_hashes,
        "counts": {
            "total_pairs": total,
            "hard_rule": hard_rule_count,
            "primary_labeled": primary_count,
            "second_labeled": len(second_rows),
            "pilot_pairs": len(pilot_ids),
        },
        "honesty_statement": (
            "Synthetic startup-candidate pairs labeled by a language model using rubric v1 "
            "and checked against a second language model on a stratified test-split pilot; "
            "not evidence of real user choices."
        ),
    }
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote final dataset, summary, and manifest to {artifacts_dir}")
    return labeled_path, summary_path, manifest_path


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Finalize labeled re-ranker dataset and build manifest."
    )
    parser.add_argument("--data-dir", type=Path, default=DATA_DIR)
    parser.add_argument("--artifacts-dir", type=Path, default=ARTIFACTS_DIR)
    parser.add_argument("--seed", type=int, default=SEED)
    args = parser.parse_args()
    finalize_dataset(
        data_dir=args.data_dir,
        artifacts_dir=args.artifacts_dir,
        seed=args.seed,
    )


if __name__ == "__main__":
    main()
