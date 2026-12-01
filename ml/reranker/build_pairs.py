"""Build train/validation/test startup-candidate pairs and apply hard rules."""

import argparse
import json
import math
import random
from collections import Counter
from pathlib import Path

from ml.reranker.config import (
    DATA_DIR,
    PAIRS_PER_TYPE_MAX,
    PAIRS_PER_TYPE_MIN,
    RUBRIC_VERSION,
    SEED,
    SPLIT_RATIOS,
)
from ml.reranker.factors import (
    compute_salary_fit,
    compute_traction_level,
    compute_work_mode_fit,
    score_profile,
)
from ml.reranker.hard_rules import evaluate_hard_rules
from ml.reranker.schemas import (
    CandidateType,
    SplitType,
    StudyCandidate,
    StudyPair,
    StudyStartup,
)


def split_startups(
    startups: list[StudyStartup], seed: int = SEED
) -> dict[str, SplitType]:
    """Assign each startup_id to exactly one split (70/15/15)."""
    rng = random.Random(seed)
    ids = [s.startup_id for s in startups]
    rng.shuffle(ids)
    total = len(ids)
    n_train = int(total * SPLIT_RATIOS["train"])
    n_val = int(total * SPLIT_RATIOS["validation"])

    mapping: dict[str, SplitType] = {}
    for idx, startup_id in enumerate(ids):
        if idx < n_train:
            mapping[startup_id] = "train"
        elif idx < n_train + n_val:
            mapping[startup_id] = "validation"
        else:
            mapping[startup_id] = "test"
    return mapping


def _is_same_city(startup: StudyStartup, candidate: StudyCandidate) -> bool:
    return startup.location.strip().casefold() == candidate.location.strip().casefold()


def _select_candidates_for_startup(
    rng: random.Random,
    startup: StudyStartup,
    pool: list[StudyCandidate],
    count: int,
) -> list[StudyCandidate]:
    """Mix same-city, likely good matches, and hard negatives while keeping >=8 non-hard pairs."""
    target_count = min(count, len(pool))
    non_hard = [c for c in pool if evaluate_hard_rules(startup, c) is None]
    hard = [c for c in pool if evaluate_hard_rules(startup, c) is not None]

    if not startup.is_verified or not non_hard:
        same_city_good = [
            c
            for c in pool
            if _is_same_city(startup, c)
            and c.sector.casefold() == startup.sector.casefold()
            and startup.stage in c.stages
        ]
        others = [c for c in pool if c not in same_city_good]
        rng.shuffle(same_city_good)
        rng.shuffle(others)
        chosen = (same_city_good + others)[:target_count]
        rng.shuffle(chosen)
        return chosen

    same_city_good = [
        c
        for c in non_hard
        if _is_same_city(startup, c)
        and c.sector.casefold() == startup.sector.casefold()
        and startup.stage in c.stages
    ]
    same_city_other = [
        c
        for c in non_hard
        if _is_same_city(startup, c) and c not in same_city_good
    ]
    other_city_good = [
        c
        for c in non_hard
        if not _is_same_city(startup, c)
        and c.sector.casefold() == startup.sector.casefold()
        and startup.stage in c.stages
    ]
    other_city_other = [
        c
        for c in non_hard
        if not _is_same_city(startup, c) and c not in other_city_good
    ]

    for bucket in (
        same_city_good,
        same_city_other,
        other_city_good,
        other_city_other,
        hard,
    ):
        rng.shuffle(bucket)

    min_non_hard = min(8, len(non_hard))
    max_hard_allowed = max(0, min(len(hard), target_count - min_non_hard))
    hard_quota = min(max_hard_allowed, rng.randint(1, 3)) if max_hard_allowed > 0 else 0
    non_hard_quota = target_count - hard_quota

    # Aim for at least half of the selected candidates from the startup's own city when available.
    same_city_pool = same_city_good + same_city_other
    same_city_target = min(len(same_city_pool), max(1, target_count // 2), non_hard_quota)

    chosen_non_hard: list[StudyCandidate] = same_city_pool[:same_city_target]
    remaining_non_hard = (
        other_city_good
        + other_city_other
        + same_city_pool[same_city_target:]
    )
    chosen_non_hard.extend(remaining_non_hard[: non_hard_quota - len(chosen_non_hard)])

    chosen = chosen_non_hard + hard[:hard_quota]
    if len(chosen) < target_count:
        used = {c.candidate_id for c in chosen}
        leftovers = [c for c in pool if c.candidate_id not in used]
        rng.shuffle(leftovers)
        chosen.extend(leftovers[: target_count - len(chosen)])

    rng.shuffle(chosen)
    return chosen


def render_for_labeler(startup: StudyStartup, candidate: StudyCandidate) -> str:
    """Render plain profile text for the LLM labeler without any factor or model scores."""
    traction = compute_traction_level(startup.customer_count, startup.monthly_revenue)
    lines = [
        f"Candidate type: {candidate.candidate_type}",
        "",
        "Startup profile:",
        f"- Name: {startup.name}",
        f"- Sector: {startup.sector}",
        f"- Stage: {startup.stage}",
        f"- Location: {startup.location}",
        f"- Business model: {startup.business_model}",
        f"- Traction level: {traction} ({startup.traction_summary})",
        f"- Customers: {startup.customer_count}",
        f"- Monthly revenue (PKR): {int(startup.monthly_revenue) if startup.monthly_revenue is not None else 'none'}",
        f"- Team size: {startup.team_size}",
        f"- Registered (SECP or NTN): {'yes' if startup.is_registered else 'no'}",
        f"- Verified: {'yes' if startup.is_verified else 'no'}",
        f"- Needed skills: {', '.join(startup.skills)}",
        f"- Funding need (PKR): {startup.funding_need_min} to {startup.funding_need_max}",
        f"- Summary: {startup.summary}",
    ]
    if candidate.candidate_type == "talent":
        lines.extend(
            [
                f"- Offered salary (PKR/month): {startup.offered_salary_min} to {startup.offered_salary_max}",
                f"- Startup work mode: {startup.work_mode}",
            ]
        )

    lines.extend(
        [
            "",
            "Candidate profile:",
            f"- Sector: {candidate.sector}",
            f"- Preferred stages: {', '.join(candidate.stages)}",
            f"- Skills: {', '.join(candidate.skills)}",
            f"- Availability: {candidate.availability} (open: {'yes' if candidate.is_open else 'no'})",
            f"- Location: {candidate.location}",
            f"- Verified: {'yes' if candidate.is_verified else 'no'}",
            f"- Summary: {candidate.summary}",
        ]
    )
    if candidate.candidate_type == "investor":
        lines.append(
            f"- Ticket range (PKR): {candidate.ticket_min} to {candidate.ticket_max}"
        )
    if candidate.candidate_type == "talent":
        lines.extend(
            [
                f"- Has GitHub: {'yes' if candidate.has_github else 'no'}",
                f"- Years experience: {candidate.years_experience}",
                f"- Expected salary (PKR/month): {candidate.expected_salary_min} to {candidate.expected_salary_max}",
                f"- Preferred work mode: {candidate.preferred_work_mode}",
                f"- Employment type: {candidate.employment_type}",
            ]
        )
    return "\n".join(lines)


def build_pairs(
    startups: list[StudyStartup],
    candidates: list[StudyCandidate],
    seed: int = SEED,
    min_per_type: int = PAIRS_PER_TYPE_MIN,
    max_per_type: int = PAIRS_PER_TYPE_MAX,
) -> tuple[list[StudyPair], dict[str, object]]:
    """Build startup-candidate pairs, apply hard rules, and return pairs and summary."""
    rng = random.Random(seed + 202)
    split_map = split_startups(startups, seed=seed)

    by_type: dict[CandidateType, list[StudyCandidate]] = {
        "mentor": [c for c in candidates if c.candidate_type == "mentor"],
        "investor": [c for c in candidates if c.candidate_type == "investor"],
        "talent": [c for c in candidates if c.candidate_type == "talent"],
    }

    pairs: list[StudyPair] = []
    split_counts: Counter[str] = Counter()
    type_counts: Counter[str] = Counter()
    hard_rule_counts: Counter[str] = Counter()
    pending_by_type: Counter[str] = Counter()
    pending_by_split: Counter[str] = Counter()
    pending_per_startup_type: dict[str, Counter[str]] = {}
    labeled_count = 0

    for startup in startups:
        split = split_map[startup.startup_id]
        pending_per_startup_type[startup.startup_id] = Counter()
        for candidate_type in ("mentor", "investor", "talent"):
            pool = by_type[candidate_type]
            k = rng.randint(min_per_type, max_per_type)
            selected = _select_candidates_for_startup(rng, startup, pool, k)
            for candidate in selected:
                factors = score_profile(startup, candidate)
                same_city = int(_is_same_city(startup, candidate))
                hard_rule = evaluate_hard_rules(startup, candidate)
                if hard_rule is not None:
                    label, reason = hard_rule
                    labeled = True
                    label_source = "hard_rule"
                    hard_rule_counts[reason] += 1
                    labeled_count += 1
                else:
                    label = None
                    reason = None
                    labeled = False
                    label_source = "pending_llm"
                    pending_by_type[candidate_type] += 1
                    pending_by_split[split] += 1
                    pending_per_startup_type[startup.startup_id][candidate_type] += 1

                pair = StudyPair(
                    pair_id=f"{startup.startup_id}__{candidate.candidate_id}",
                    split=split,
                    startup_id=startup.startup_id,
                    candidate_id=candidate.candidate_id,
                    candidate_type=candidate_type,
                    rubric_version=RUBRIC_VERSION,
                    factors=factors,
                    same_city=same_city,
                    team_size=startup.team_size,
                    is_registered=startup.is_registered,
                    customer_count_log=round(math.log1p(startup.customer_count), 6),
                    monthly_revenue_log=round(
                        math.log1p(float(startup.monthly_revenue or 0.0)), 6
                    ),
                    salary_fit=compute_salary_fit(startup, candidate),
                    work_mode_fit=compute_work_mode_fit(startup, candidate),
                    has_github=int(candidate.has_github)
                    if candidate_type == "talent"
                    else 0,
                    years_experience=candidate.years_experience
                    if candidate_type == "talent"
                    else 0,
                    label=label,
                    label_reason=reason,
                    labeled=labeled,
                    label_source=label_source,
                )
                pairs.append(pair)
                split_counts[split] += 1
                type_counts[candidate_type] += 1

    startups_with_min_8 = sum(
        1
        for counts in pending_per_startup_type.values()
        if all(counts[t] >= 8 for t in ("mentor", "investor", "talent"))
    )

    summary: dict[str, object] = {
        "rubric_version": RUBRIC_VERSION,
        "total_pairs": len(pairs),
        "labeled_by_hard_rule": labeled_count,
        "pending_llm": len(pairs) - labeled_count,
        "pending_llm_by_candidate_type": dict(sorted(pending_by_type.items())),
        "pending_llm_by_split": dict(sorted(pending_by_split.items())),
        "startups_with_min_8_pending_per_type": startups_with_min_8,
        "splits": dict(sorted(split_counts.items())),
        "candidate_types": dict(sorted(type_counts.items())),
        "hard_rules": dict(sorted(hard_rule_counts.items())),
    }
    return pairs, summary


def load_jsonl(path: Path, model_cls: type) -> list:
    items = []
    with path.open("r", encoding="utf-8") as handle:
        for line in handle:
            line = line.strip()
            if line:
                items.append(model_cls.model_validate_json(line))
    return items


def run_build_pairs(data_dir: Path = DATA_DIR, seed: int = SEED) -> tuple[Path, Path]:
    """Read startups.jsonl and candidates.jsonl, write pairs.jsonl and pairs_summary.json."""
    startups = load_jsonl(data_dir / "startups.jsonl", StudyStartup)
    candidates = load_jsonl(data_dir / "candidates.jsonl", StudyCandidate)
    pairs, summary = build_pairs(startups, candidates, seed=seed)

    pairs_path = data_dir / "pairs.jsonl"
    summary_path = data_dir / "pairs_summary.json"

    with pairs_path.open("w", encoding="utf-8") as handle:
        for pair in pairs:
            handle.write(pair.model_dump_json() + "\n")

    summary_path.write_text(
        json.dumps(summary, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )
    return pairs_path, summary_path


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Build startup-candidate pairs for the offline re-ranker study."
    )
    parser.add_argument("--data-dir", type=Path, default=DATA_DIR)
    parser.add_argument("--seed", type=int, default=SEED)
    args = parser.parse_args()
    run_build_pairs(data_dir=args.data_dir, seed=args.seed)


if __name__ == "__main__":
    main()
