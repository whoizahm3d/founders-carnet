"""Compute inter-labeler agreement and pilot gate metrics."""

from __future__ import annotations

import argparse
import json
import math
import warnings
from collections import Counter
from pathlib import Path
from typing import Any

from ml.reranker.build_pairs import load_jsonl, render_for_labeler
from ml.reranker.config import (
    ARTIFACTS_DIR,
    DATA_DIR,
    FACTOR_KEYS,
    PILOT_KAPPA_THRESHOLD,
    PILOT_MIN_GROUP_SIZE,
    PILOT_WITHIN_ONE_THRESHOLD,
)
from ml.reranker.schemas import StudyCandidate, StudyPair, StudyStartup

_CANDIDATE_TYPES = ("mentor", "investor", "talent")
_DISAGREEMENT_ORDER = ("talent", "mentor", "investor")
_GRADES = (0, 1, 2, 3)


def quadratic_weighted_kappa(
    y_true: list[int], y_pred: list[int], num_classes: int = 4
) -> float | None:
    """Compute quadratic weighted Cohen's kappa, or None if undefined."""
    n = len(y_true)
    if n < 2 or n != len(y_pred):
        return None
    obs = [[0] * num_classes for _ in range(num_classes)]
    row_sum = [0] * num_classes
    col_sum = [0] * num_classes
    for a, b in zip(y_true, y_pred, strict=True):
        obs[a][b] += 1
        row_sum[a] += 1
        col_sum[b] += 1

    denom_scale = float((num_classes - 1) ** 2)
    num = 0.0
    den = 0.0
    for i in range(num_classes):
        for j in range(num_classes):
            weight = ((i - j) ** 2) / denom_scale
            expected = (row_sum[i] * col_sum[j]) / n
            num += weight * obs[i][j]
            den += weight * expected
    if den == 0.0:
        return None
    return round(1.0 - (num / den), 6)


def _average_ranks(values: list[int]) -> list[float]:
    indexed = sorted(enumerate(values), key=lambda item: item[1])
    ranks = [0.0] * len(values)
    i = 0
    while i < len(indexed):
        j = i + 1
        while j < len(indexed) and indexed[j][1] == indexed[i][1]:
            j += 1
        avg_rank = (i + 1 + j) / 2.0
        for k in range(i, j):
            ranks[indexed[k][0]] = avg_rank
        i = j
    return ranks


def spearman_correlation(first: list[int], second: list[int]) -> float | None:
    """Compute Spearman rank correlation with tie handling, or None if undefined."""
    n = len(first)
    if n < 2 or n != len(second):
        return None
    rx = _average_ranks(first)
    ry = _average_ranks(second)
    mean_x = sum(rx) / n
    mean_y = sum(ry) / n
    cov = sum((a - mean_x) * (b - mean_y) for a, b in zip(rx, ry, strict=True))
    var_x = sum((a - mean_x) ** 2 for a in rx)
    var_y = sum((b - mean_y) ** 2 for b in ry)
    if var_x <= 0.0 or var_y <= 0.0:
        return None
    return round(cov / math.sqrt(var_x * var_y), 6)


def confusion_matrix_4x4(y_true: list[int], y_pred: list[int]) -> list[list[int]]:
    """Build a 4x4 confusion matrix for grades 0 to 3."""
    matrix = [[0, 0, 0, 0] for _ in range(4)]
    for a, b in zip(y_true, y_pred, strict=True):
        matrix[a][b] += 1
    return matrix


def compute_pair_metrics(
    grades_primary: list[int], grades_second: list[int]
) -> dict[str, Any]:
    """Compute agreement metrics for two aligned lists of integer grades (0 to 3)."""
    n = len(grades_primary)
    if n == 0:
        return {
            "count": 0,
            "quadratic_weighted_kappa": None,
            "spearman": None,
            "exact_agreement": None,
            "within_one_agreement": None,
            "confusion_matrix": confusion_matrix_4x4([], []),
        }
    exact = sum(
        1 for a, b in zip(grades_primary, grades_second, strict=True) if a == b
    ) / n
    within_one = (
        sum(
            1
            for a, b in zip(grades_primary, grades_second, strict=True)
            if abs(a - b) <= 1
        )
        / n
    )
    return {
        "count": n,
        "quadratic_weighted_kappa": quadratic_weighted_kappa(
            grades_primary, grades_second
        ),
        "spearman": spearman_correlation(grades_primary, grades_second),
        "exact_agreement": round(exact, 6),
        "within_one_agreement": round(within_one, 6),
        "confusion_matrix": confusion_matrix_4x4(grades_primary, grades_second),
    }


def _load_label_records(path: Path) -> dict[str, tuple[int, str]]:
    if not path.exists():
        return {}
    records: dict[str, tuple[int, str]] = {}
    with path.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            records[str(row["pair_id"])] = (
                int(row["grade"]),
                str(row.get("reason") or ""),
            )
    return records


def _load_label_map(path: Path) -> dict[str, int]:
    return {pid: grade for pid, (grade, _) in _load_label_records(path).items()}


def _count_failed_batches(raw_path: Path) -> int:
    if not raw_path.exists():
        return 0
    latest_status: dict[str, str] = {}
    with raw_path.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            latest_status[str(row["batch_id"])] = str(row.get("status", ""))
    return sum(1 for status in latest_status.values() if status == "failed")


def _load_pairs_with_cosine(data_dir: Path) -> tuple[list[StudyPair], dict[str, float | None]]:
    scored_path = data_dir / "pairs_scored.jsonl"
    if scored_path.exists():
        path = scored_path
    else:
        fallback_path = data_dir / "pairs.jsonl"
        if not fallback_path.exists():
            raise FileNotFoundError(f"Neither {scored_path} nor {fallback_path} exists")
        msg = f"WARNING: {scored_path} not found; falling back to {fallback_path}."
        warnings.warn(msg, stacklevel=2)
        print(msg)
        path = fallback_path

    pairs: list[StudyPair] = []
    cosine_by_id: dict[str, float | None] = {}
    with path.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            raw = json.loads(line)
            pair = StudyPair.model_validate(raw)
            pairs.append(pair)
            cos = raw.get("cosine_similarity")
            cosine_by_id[pair.pair_id] = float(cos) if cos is not None else None
    return pairs, cosine_by_id


def _load_pairs(data_dir: Path) -> list[StudyPair]:
    pairs, _ = _load_pairs_with_cosine(data_dir)
    return pairs


def _grade_dist(
    labels: dict[str, int],
    pair_types: dict[str, str],
) -> dict[str, dict[str, int]]:
    overall: Counter[int] = Counter()
    by_type: dict[str, Counter[int]] = {t: Counter() for t in _CANDIDATE_TYPES}
    for pair_id, grade in labels.items():
        overall[grade] += 1
        c_type = pair_types.get(pair_id)
        if c_type in by_type:
            by_type[c_type][grade] += 1
    result = {
        "overall": {str(g): overall[g] for g in _GRADES},
    }
    for c_type in _CANDIDATE_TYPES:
        result[c_type] = {str(g): by_type[c_type][g] for g in _GRADES}
    return result


def compute_agreement(
    *,
    data_dir: Path = DATA_DIR,
    artifacts_dir: Path = ARTIFACTS_DIR,
) -> dict[str, Any]:
    """Compute primary vs second agreement and pilot gate, writing label_agreement.json."""
    pairs = _load_pairs(data_dir)
    pair_types = {p.pair_id: p.candidate_type for p in pairs}

    primary_labels = _load_label_map(data_dir / "labels_primary.jsonl")
    second_labels = _load_label_map(data_dir / "labels_second.jsonl")

    pilot_path = data_dir / "pilot_pairs.json"
    pilot_ids: set[str] = set()
    if pilot_path.exists():
        pilot_ids = {
            str(pid) for pid in json.loads(pilot_path.read_text(encoding="utf-8"))
        }

    shared_ids = sorted(set(primary_labels.keys()) & set(second_labels.keys()))
    all_primary = [primary_labels[pid] for pid in shared_ids]
    all_second = [second_labels[pid] for pid in shared_ids]

    by_type_metrics: dict[str, dict[str, Any]] = {}
    for c_type in _CANDIDATE_TYPES:
        type_ids = [pid for pid in shared_ids if pair_types.get(pid) == c_type]
        by_type_metrics[c_type] = compute_pair_metrics(
            [primary_labels[pid] for pid in type_ids],
            [second_labels[pid] for pid in type_ids],
        )

    pilot_shared = [pid for pid in shared_ids if pid in pilot_ids]
    pilot_overall = compute_pair_metrics(
        [primary_labels[pid] for pid in pilot_shared],
        [second_labels[pid] for pid in pilot_shared],
    )
    pilot_by_type: dict[str, dict[str, Any]] = {}
    qualifying_types = 0
    gate_ok = True
    for c_type in _CANDIDATE_TYPES:
        type_pilot_ids = [pid for pid in pilot_shared if pair_types.get(pid) == c_type]
        metrics = compute_pair_metrics(
            [primary_labels[pid] for pid in type_pilot_ids],
            [second_labels[pid] for pid in type_pilot_ids],
        )
        pilot_by_type[c_type] = metrics
        if metrics["count"] >= PILOT_MIN_GROUP_SIZE:
            qualifying_types += 1
            kappa = metrics["quadratic_weighted_kappa"]
            within_one = metrics["within_one_agreement"]
            if (
                kappa is None
                or kappa < PILOT_KAPPA_THRESHOLD
                or within_one is None
                or within_one < PILOT_WITHIN_ONE_THRESHOLD
            ):
                gate_ok = False

    passes_gate = qualifying_types > 0 and gate_ok

    report: dict[str, Any] = {
        "overall": compute_pair_metrics(all_primary, all_second),
        "by_candidate_type": by_type_metrics,
        "grade_distribution": {
            "primary": _grade_dist(primary_labels, pair_types),
            "second": _grade_dist(second_labels, pair_types),
        },
        "failed_or_missing_batches": {
            "primary_failed_batches": _count_failed_batches(
                data_dir / "labels_primary_raw.jsonl"
            ),
            "second_failed_batches": _count_failed_batches(
                data_dir / "labels_second_raw.jsonl"
            ),
            "pilot_missing_primary": sum(
                1 for pid in pilot_ids if pid not in primary_labels
            ),
            "pilot_missing_second": sum(
                1 for pid in pilot_ids if pid not in second_labels
            ),
        },
        "pilot_gate": {
            "overall": pilot_overall,
            "by_candidate_type": pilot_by_type,
            "thresholds": {
                "kappa_min": PILOT_KAPPA_THRESHOLD,
                "within_one_min": PILOT_WITHIN_ONE_THRESHOLD,
                "min_pilot_pairs_per_type": PILOT_MIN_GROUP_SIZE,
            },
            "passes_gate": passes_gate,
        },
    }

    artifacts_dir.mkdir(parents=True, exist_ok=True)
    out_path = artifacts_dir / "label_agreement.json"
    out_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    _print_summary(report, out_path)
    return report


def _print_summary(report: dict[str, Any], out_path: Path) -> None:
    print(f"Agreement report written to {out_path}")
    print("Group      | Count | Kappa    | Spearman | Exact    | Within-1")
    print("-" * 64)
    rows = [("overall", report["overall"])] + [
        (t, report["by_candidate_type"][t]) for t in _CANDIDATE_TYPES
    ]
    for name, metrics in rows:
        kappa = f"{metrics['quadratic_weighted_kappa']:.3f}" if metrics["quadratic_weighted_kappa"] is not None else "null"
        spear = f"{metrics['spearman']:.3f}" if metrics["spearman"] is not None else "null"
        exact = f"{metrics['exact_agreement']:.3f}" if metrics["exact_agreement"] is not None else "null"
        within1 = f"{metrics['within_one_agreement']:.3f}" if metrics["within_one_agreement"] is not None else "null"
        print(
            f"{name:<10} | {metrics['count']:>5} | {kappa:>8} | {spear:>8} | {exact:>8} | {within1:>8}"
        )
    print(f"Pilot gate passes_gate: {report['pilot_gate']['passes_gate']}")


def write_disagreements_report(
    *,
    data_dir: Path = DATA_DIR,
    artifacts_dir: Path = ARTIFACTS_DIR,
) -> Path:
    """Write artifacts/label_disagreements.md for pilot pairs where grades differ."""
    pairs, cosine_by_id = _load_pairs_with_cosine(data_dir)
    pairs_by_id = {p.pair_id: p for p in pairs}
    startups = {
        s.startup_id: s for s in load_jsonl(data_dir / "startups.jsonl", StudyStartup)
    }
    candidates = {
        c.candidate_id: c
        for c in load_jsonl(data_dir / "candidates.jsonl", StudyCandidate)
    }
    primary_records = _load_label_records(data_dir / "labels_primary.jsonl")
    second_records = _load_label_records(data_dir / "labels_second.jsonl")

    pilot_path = data_dir / "pilot_pairs.json"
    pilot_ids: set[str] = set()
    if pilot_path.exists():
        pilot_ids = {
            str(pid) for pid in json.loads(pilot_path.read_text(encoding="utf-8"))
        }

    disagreements_by_type: dict[str, list[str]] = {t: [] for t in _DISAGREEMENT_ORDER}
    for pid in sorted(pilot_ids):
        if pid not in primary_records or pid not in second_records:
            continue
        p_grade, _ = primary_records[pid]
        s_grade, _ = second_records[pid]
        if abs(p_grade - s_grade) >= 1 and pid in pairs_by_id:
            c_type = pairs_by_id[pid].candidate_type
            disagreements_by_type[c_type].append(pid)

    lines: list[str] = [
        "# Pilot Label Disagreements",
        "",
        "Pilot pairs where the primary and second labeler grades differ by 1 or more.",
        "",
    ]

    total = sum(len(v) for v in disagreements_by_type.values())
    lines.append(f"Total disagreements: {total}")
    lines.append("")

    for c_type in _DISAGREEMENT_ORDER:
        pids = disagreements_by_type[c_type]
        lines.append(f"## {c_type.capitalize()} ({len(pids)})")
        lines.append("")
        if not pids:
            lines.append("No disagreements.")
            lines.append("")
            continue

        for pid in pids:
            pair = pairs_by_id[pid]
            startup = startups[pair.startup_id]
            candidate = candidates[pair.candidate_id]
            p_grade, p_reason = primary_records[pid]
            s_grade, s_reason = second_records[pid]
            cosine = cosine_by_id.get(pid)

            lines.append(f"### {pid}")
            lines.append("")
            lines.append(f"- Primary grade: {p_grade} | Reason: {p_reason}")
            lines.append(f"- Second grade: {s_grade} | Reason: {s_reason}")
            lines.append("")
            lines.append("Key factors:")
            for key in FACTOR_KEYS:
                lines.append(f"- {key}: {pair.factors.get(key)}")
            lines.append(
                f"- cosine_similarity: {cosine if cosine is not None else 'n/a'}"
            )
            lines.append(f"- same_city: {pair.same_city}")
            if c_type == "talent":
                lines.append(f"- salary_fit: {pair.salary_fit}")
                lines.append(f"- work_mode_fit: {pair.work_mode_fit}")
            lines.append("")
            lines.append("Profile text sent to labeler:")
            lines.append("")
            lines.append("```text")
            lines.append(render_for_labeler(startup, candidate))
            lines.append("```")
            lines.append("")

    artifacts_dir.mkdir(parents=True, exist_ok=True)
    out_path = artifacts_dir / "label_disagreements.md"
    out_path.write_text("\n".join(lines), encoding="utf-8")
    print(f"Disagreements report written to {out_path} ({total} pairs)")
    return out_path


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Compute primary vs second labeler agreement and pilot gate."
    )
    parser.add_argument("--data-dir", type=Path, default=DATA_DIR)
    parser.add_argument("--artifacts-dir", type=Path, default=ARTIFACTS_DIR)
    parser.add_argument(
        "--disagreements",
        action="store_true",
        help="Write artifacts/label_disagreements.md for pilot pairs that differ.",
    )
    args = parser.parse_args()
    compute_agreement(data_dir=args.data_dir, artifacts_dir=args.artifacts_dir)
    if args.disagreements:
        write_disagreements_report(
            data_dir=args.data_dir, artifacts_dir=args.artifacts_dir
        )


if __name__ == "__main__":
    main()
