"""Batch and grade pending startup-candidate pairs with an LLM labeler."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import random
import warnings
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from ml.reranker.build_pairs import load_jsonl, render_for_labeler
from ml.reranker.config import (
    DATA_DIR,
    DEFAULT_API_KEY_ENV,
    DEFAULT_MAX_RETRIES,
    DEFAULT_MIN_DELAY_SECONDS,
    DEFAULT_PRIMARY_MODEL,
    DEFAULT_SECOND_MODEL,
    MAX_BATCH_CANDIDATES,
    RUBRIC_VERSION,
    SECOND_LABELER_SAMPLE_RATE,
    SEED,
)
from ml.reranker.labeler_client import (
    DailyQuotaExhaustedError,
    GeminiLabelerClient,
    LabelerClient,
)
from ml.reranker.rubric import get_rubric_text
from ml.reranker.schemas import (
    CandidateType,
    SplitType,
    StudyCandidate,
    StudyPair,
    StudyStartup,
)


@dataclass(frozen=True)
class LabelBatch:
    batch_id: str
    startup_id: str
    candidate_type: CandidateType
    split: SplitType
    is_pilot: bool
    pairs: tuple[StudyPair, ...]
    candidate_order: tuple[str, ...]


def balanced_batch_sizes(total: int, max_size: int = MAX_BATCH_CANDIDATES) -> list[int]:
    """Split total items into balanced batches of at most max_size (e.g. 15 -> [8, 7])."""
    if total <= 0:
        return []
    num_batches = math.ceil(total / max_size)
    base, rem = divmod(total, num_batches)
    return [base + (1 if idx < rem else 0) for idx in range(num_batches)]


def build_batches(
    pairs: list[StudyPair],
    *,
    is_pilot: bool,
    seed: int = SEED,
    max_size: int = MAX_BATCH_CANDIDATES,
    labeler: str = "primary",
    rubric_version: str = RUBRIC_VERSION,
) -> list[LabelBatch]:
    """Group pending pairs by (startup_id, candidate_type) and split into balanced batches."""
    grouped: dict[tuple[str, CandidateType], list[StudyPair]] = defaultdict(list)
    for pair in sorted(pairs, key=lambda p: (p.startup_id, p.candidate_type, p.pair_id)):
        grouped[(pair.startup_id, pair.candidate_type)].append(pair)

    prefix = "pilot__" if is_pilot else ""
    batches: list[LabelBatch] = []
    for (startup_id, candidate_type), group_pairs in sorted(grouped.items()):
        sizes = balanced_batch_sizes(len(group_pairs), max_size=max_size)
        offset = 0
        for size in sizes:
            chunk = list(group_pairs[offset : offset + size])
            offset += size
            sorted_pair_ids = sorted(p.pair_id for p in chunk)
            digest_input = f"{labeler}:{rubric_version}:" + ",".join(sorted_pair_ids)
            short_hash = hashlib.sha256(digest_input.encode("utf-8")).hexdigest()[:12]
            batch_id = f"{prefix}{startup_id}__{candidate_type}__{short_hash}"
            rng = random.Random(f"{seed}:{batch_id}")
            rng.shuffle(chunk)
            batches.append(
                LabelBatch(
                    batch_id=batch_id,
                    startup_id=startup_id,
                    candidate_type=candidate_type,
                    split=chunk[0].split,
                    is_pilot=is_pilot,
                    pairs=tuple(chunk),
                    candidate_order=tuple(p.candidate_id for p in chunk),
                )
            )
    return batches


def sample_second_batches(
    batches: list[LabelBatch],
    *,
    seed: int = SEED,
    sample_rate: float = SECOND_LABELER_SAMPLE_RATE,
) -> list[LabelBatch]:
    """Deterministically sample a fraction of non-pilot batches for the second labeler."""
    if not batches:
        return []
    ordered = sorted(batches, key=lambda b: b.batch_id)
    target = max(1, round(len(ordered) * sample_rate))
    target = min(target, len(ordered))
    rng = random.Random(seed)
    chosen_indices = set(rng.sample(range(len(ordered)), k=target))
    return [b for idx, b in enumerate(ordered) if idx in chosen_indices]


def build_batch_prompt(
    startup: StudyStartup,
    candidates: list[StudyCandidate],
    candidate_type: CandidateType,
) -> str:
    """Build the grading prompt using render_for_labeler and the v1 rubric."""
    rubric_text = get_rubric_text(candidate_type)
    header = (
        "You grade how useful it would be to introduce a startup to each candidate in "
        f"Pakistan. Candidate type is {candidate_type}. Grade each candidate 0, 1, 2 or 3 "
        "using the rubric below. Use only the profile text and fields given. Do not "
        f"invent facts. Rubric: {rubric_text}. Return only JSON: "
        '[{"candidate_id": "...", "grade": 0, "reason": "one short sentence naming the '
        'features used"}]'
    )
    sections = [header]
    for candidate in candidates:
        rendered = render_for_labeler(startup, candidate)
        sections.append(f"---\nCandidate ID: {candidate.candidate_id}\n{rendered}")
    return "\n\n".join(sections)


def _strip_json_fences(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        return "\n".join(lines).strip()
    return text


def validate_batch_response(
    raw_text: str,
    expected_candidate_ids: list[str] | tuple[str, ...],
) -> dict[str, tuple[int, str]]:
    """Validate model JSON response against strict batch schema and ID rules."""
    cleaned = _strip_json_fences(raw_text)
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON response: {exc}") from exc

    if not isinstance(parsed, list):
        raise ValueError("Response must be a JSON array")

    expected_set = set(expected_candidate_ids)
    results: dict[str, tuple[int, str]] = {}

    for item in parsed:
        if not isinstance(item, dict):
            raise ValueError("Each response item must be a JSON object")
        cid = item.get("candidate_id")
        if not isinstance(cid, str) or not cid:
            raise ValueError("Missing or invalid candidate_id")
        if cid in results:
            raise ValueError(f"Duplicate candidate_id in response: {cid}")
        if cid not in expected_set:
            raise ValueError(f"Unexpected candidate_id in response: {cid}")

        grade = item.get("grade")
        if isinstance(grade, bool) or not isinstance(grade, int) or not (0 <= grade <= 3):
            raise ValueError(f"Invalid grade for {cid}: {grade!r}")

        reason = item.get("reason")
        if not isinstance(reason, str):
            raise ValueError(f"Missing or non-string reason for {cid}")
        reason_clean = reason.strip()
        if not reason_clean:
            raise ValueError(f"Empty reason for {cid}")
        if len(reason_clean) > 200:
            raise ValueError(f"Reason exceeds 200 characters for {cid}")

        results[cid] = (grade, reason_clean)

    missing = expected_set - set(results.keys())
    if missing:
        raise ValueError(f"Missing candidate_ids in response: {sorted(missing)}")

    return results


def _load_pairs_input(data_dir: Path) -> list[StudyPair]:
    scored_path = data_dir / "pairs_scored.jsonl"
    if scored_path.exists():
        return load_jsonl(scored_path, StudyPair)
    fallback_path = data_dir / "pairs.jsonl"
    if fallback_path.exists():
        msg = (
            f"WARNING: {scored_path} not found; falling back to {fallback_path}. "
            "Run embed_pairs before finalize."
        )
        warnings.warn(msg, stacklevel=2)
        print(msg)
        return load_jsonl(fallback_path, StudyPair)
    raise FileNotFoundError(f"Neither {scored_path} nor {fallback_path} exists")


def _load_pilot_ids(data_dir: Path) -> set[str]:
    pilot_path = data_dir / "pilot_pairs.json"
    if not pilot_path.exists():
        return set()
    data = json.loads(pilot_path.read_text(encoding="utf-8"))
    if not isinstance(data, list):
        raise ValueError(f"{pilot_path} must contain a JSON list of pair_ids")
    return {str(pid) for pid in data}


def _load_existing_labels(labels_path: Path) -> tuple[set[str], set[str]]:
    if not labels_path.exists():
        return set(), set()
    labeled_pair_ids: set[str] = set()
    done_batch_ids: set[str] = set()
    with labels_path.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if not line:
                continue
            row = json.loads(line)
            if "pair_id" in row:
                labeled_pair_ids.add(str(row["pair_id"]))
            if "batch_id" in row:
                done_batch_ids.add(str(row["batch_id"]))
    return labeled_pair_ids, done_batch_ids


def run_labeling(
    *,
    data_dir: Path = DATA_DIR,
    labeler: str = "primary",
    model_name: str | None = None,
    api_key_env: str = DEFAULT_API_KEY_ENV,
    split: SplitType | None = None,
    candidate_type: CandidateType | None = None,
    limit_batches: int | None = None,
    max_batch: int = MAX_BATCH_CANDIDATES,
    min_delay: float = DEFAULT_MIN_DELAY_SECONDS,
    pilot_only: bool = False,
    dry_run: bool = False,
    seed: int = SEED,
    max_validation_retries: int = DEFAULT_MAX_RETRIES,
    client: LabelerClient | None = None,
) -> dict[str, int]:
    """Run batch LLM labeling (or dry-run) and return summary counts."""
    if labeler not in ("primary", "second"):
        raise ValueError("labeler must be 'primary' or 'second'")
    if not 1 <= max_batch <= 15:
        raise ValueError("max_batch must be between 1 and 15")

    resolved_model = model_name or (
        DEFAULT_PRIMARY_MODEL if labeler == "primary" else DEFAULT_SECOND_MODEL
    )

    startups = {s.startup_id: s for s in load_jsonl(data_dir / "startups.jsonl", StudyStartup)}
    candidates = {
        c.candidate_id: c for c in load_jsonl(data_dir / "candidates.jsonl", StudyCandidate)
    }
    all_pairs = _load_pairs_input(data_dir)
    pending_pairs = [
        p for p in all_pairs if p.label_source == "pending_llm" and not p.labeled
    ]

    pilot_ids = _load_pilot_ids(data_dir)
    if pilot_only and not pilot_ids:
        raise FileNotFoundError(
            f"pilot_pairs.json not found or empty in {data_dir}. Run pilot select first."
        )

    pilot_pending = [p for p in pending_pairs if p.pair_id in pilot_ids]
    non_pilot_pending = [p for p in pending_pairs if p.pair_id not in pilot_ids]

    pilot_batches = build_batches(
        pilot_pending,
        is_pilot=True,
        seed=seed,
        max_size=max_batch,
        labeler=labeler,
        rubric_version=RUBRIC_VERSION,
    )
    non_pilot_batches = build_batches(
        non_pilot_pending,
        is_pilot=False,
        seed=seed,
        max_size=max_batch,
        labeler=labeler,
        rubric_version=RUBRIC_VERSION,
    )

    if pilot_only:
        selected_batches = pilot_batches
    elif labeler == "second":
        sampled_non_pilot = sample_second_batches(
            non_pilot_batches, seed=seed, sample_rate=SECOND_LABELER_SAMPLE_RATE
        )
        selected_batches = pilot_batches + sampled_non_pilot
    else:
        selected_batches = pilot_batches + non_pilot_batches

    if split is not None:
        selected_batches = [b for b in selected_batches if b.split == split]
    if candidate_type is not None:
        selected_batches = [
            b for b in selected_batches if b.candidate_type == candidate_type
        ]

    labels_path = data_dir / f"labels_{labeler}.jsonl"
    raw_path = data_dir / f"labels_{labeler}_raw.jsonl"
    labeled_pair_ids, done_batch_ids = _load_existing_labels(labels_path)

    todo_batches: list[LabelBatch] = []
    skipped_batches = 0
    for batch in selected_batches:
        all_pairs_done = all(p.pair_id in labeled_pair_ids for p in batch.pairs)
        if batch.batch_id in done_batch_ids or all_pairs_done:
            skipped_batches += 1
            continue
        todo_batches.append(batch)

    if limit_batches is not None:
        todo_batches = todo_batches[:limit_batches]

    if dry_run:
        type_counts: Counter[str] = Counter()
        split_counts: Counter[str] = Counter()
        sample_written: set[str] = set()
        for batch in todo_batches:
            for pair in batch.pairs:
                if pair.pair_id in labeled_pair_ids:
                    continue
                type_counts[pair.candidate_type] += 1
                split_counts[pair.split] += 1
            if batch.candidate_type not in sample_written:
                startup = startups[batch.startup_id]
                batch_cands = [candidates[cid] for cid in batch.candidate_order]
                prompt = build_batch_prompt(startup, batch_cands, batch.candidate_type)
                sample_path = data_dir / f"sample_prompt_{batch.candidate_type}.txt"
                sample_path.write_text(prompt, encoding="utf-8")
                sample_written.add(batch.candidate_type)

        print(f"Dry run for labeler={labeler} model={resolved_model}")
        print(f"Batches to run: {len(todo_batches)} (skipped={skipped_batches})")
        print(f"Estimated API calls: {len(todo_batches)}")
        print(f"Pairs by candidate_type: {dict(sorted(type_counts.items()))}")
        print(f"Pairs by split: {dict(sorted(split_counts.items()))}")
        return {
            "batches_done": 0,
            "batches_failed": 0,
            "batches_skipped": skipped_batches,
            "calls_made": 0,
            "batches_planned": len(todo_batches),
        }

    active_client = client or GeminiLabelerClient(
        model_name=resolved_model,
        api_key_env=api_key_env,
        max_retries=max_validation_retries,
        min_delay_seconds=min_delay,
    )

    batches_done = 0
    batches_failed = 0
    calls_made = 0
    quota_exhausted = 0

    data_dir.mkdir(parents=True, exist_ok=True)
    with (
        labels_path.open("a", encoding="utf-8") as labels_handle,
        raw_path.open("a", encoding="utf-8") as raw_handle,
    ):
        for batch in todo_batches:
            pairs_to_grade = [p for p in batch.pairs if p.pair_id not in labeled_pair_ids]
            order_to_grade = [p.candidate_id for p in pairs_to_grade]
            startup = startups[batch.startup_id]
            batch_cands = [candidates[cid] for cid in order_to_grade]
            prompt = build_batch_prompt(startup, batch_cands, batch.candidate_type)

            validated: dict[str, tuple[int, str]] | None = None
            last_raw = ""
            last_error = ""
            hit_daily_quota = False

            for _attempt in range(max_validation_retries):
                calls_made += 1
                try:
                    last_raw = active_client.grade_batch(prompt)
                    validated = validate_batch_response(last_raw, order_to_grade)
                    break
                except DailyQuotaExhaustedError as exc:
                    last_error = f"{type(exc).__name__}: {exc}"
                    hit_daily_quota = True
                    break
                except Exception as exc:
                    last_error = f"{type(exc).__name__}: {exc}"

            timestamp = datetime.now(UTC).isoformat()
            status = (
                "ok"
                if validated is not None
                else ("quota_exhausted" if hit_daily_quota else "failed")
            )
            raw_record = {
                "batch_id": batch.batch_id,
                "startup_id": batch.startup_id,
                "candidate_type": batch.candidate_type,
                "pair_ids": [p.pair_id for p in pairs_to_grade],
                "candidate_order": order_to_grade,
                "status": status,
                "raw_response": last_raw,
                "error": "" if validated is not None else last_error,
                "labeler_name": labeler,
                "model": resolved_model,
                "rubric_version": RUBRIC_VERSION,
                "timestamp": timestamp,
            }
            raw_handle.write(json.dumps(raw_record) + "\n")
            raw_handle.flush()

            if hit_daily_quota:
                labels_handle.flush()
                quota_exhausted = 1
                print(
                    f"Daily quota exhausted for {resolved_model}. "
                    "Resume later with the same command; finished batches are kept."
                )
                break

            if validated is None:
                batches_failed += 1
                continue

            for pair in pairs_to_grade:
                grade, reason = validated[pair.candidate_id]
                label_row = {
                    "pair_id": pair.pair_id,
                    "grade": grade,
                    "reason": reason,
                    "labeler_name": labeler,
                    "model": resolved_model,
                    "rubric_version": RUBRIC_VERSION,
                    "batch_id": batch.batch_id,
                    "timestamp": timestamp,
                }
                labels_handle.write(json.dumps(label_row) + "\n")
                labeled_pair_ids.add(pair.pair_id)
            labels_handle.flush()
            batches_done += 1

    target_pair_ids = [p.pair_id for b in selected_batches for p in b.pairs]
    missing_labels = (
        0
        if quota_exhausted
        else sum(1 for pid in target_pair_ids if pid not in labeled_pair_ids)
    )
    if not quota_exhausted:
        print(f"Missing target labels: {missing_labels}")

    summary = {
        "batches_done": batches_done,
        "batches_failed": batches_failed,
        "batches_skipped": skipped_batches,
        "calls_made": calls_made,
        "quota_exhausted": quota_exhausted,
        "missing_labels": missing_labels,
    }
    print(
        f"Labeling complete ({labeler}): "
        f"done={batches_done}, failed={batches_failed}, "
        f"skipped={skipped_batches}, calls={calls_made}"
    )
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Grade pending re-ranker pairs using an LLM labeler."
    )
    parser.add_argument("--data-dir", type=Path, default=DATA_DIR)
    parser.add_argument("--labeler", required=True, choices=["primary", "second"])
    parser.add_argument("--model", default=None)
    parser.add_argument("--api-key-env", default=DEFAULT_API_KEY_ENV)
    parser.add_argument("--split", default=None, choices=["train", "validation", "test"])
    parser.add_argument(
        "--candidate-type", default=None, choices=["mentor", "investor", "talent"]
    )
    parser.add_argument("--limit-batches", type=int, default=None)
    parser.add_argument("--max-batch", type=int, default=MAX_BATCH_CANDIDATES)
    parser.add_argument("--max-retries", type=int, default=DEFAULT_MAX_RETRIES)
    parser.add_argument("--min-delay", type=float, default=DEFAULT_MIN_DELAY_SECONDS)
    parser.add_argument("--pilot-only", action="store_true")
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--seed", type=int, default=SEED)
    args = parser.parse_args()

    if not 1 <= args.max_batch <= 15:
        parser.error("--max-batch must be between 1 and 15")

    summary = run_labeling(
        data_dir=args.data_dir,
        labeler=args.labeler,
        model_name=args.model,
        api_key_env=args.api_key_env,
        split=args.split,
        candidate_type=args.candidate_type,
        limit_batches=args.limit_batches,
        max_batch=args.max_batch,
        min_delay=args.min_delay,
        pilot_only=args.pilot_only,
        dry_run=args.dry_run,
        seed=args.seed,
        max_validation_retries=args.max_retries,
    )
    if summary.get("quota_exhausted") or summary.get("missing_labels", 0) > 0:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
