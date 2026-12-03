"""Select whole startup groups from the test split for the AI-only pilot."""

from __future__ import annotations

import argparse
import json
import random
import warnings
from collections import defaultdict
from pathlib import Path

from ml.reranker.build_pairs import load_jsonl
from ml.reranker.config import DATA_DIR, SEED
from ml.reranker.schemas import StudyPair

DEFAULT_PILOT_STARTUPS = 3
_REQUIRED_TYPES = {"mentor", "investor", "talent"}


def _load_pairs_for_pilot(data_dir: Path) -> list[StudyPair]:
    scored_path = data_dir / "pairs_scored.jsonl"
    if scored_path.exists():
        return load_jsonl(scored_path, StudyPair)
    fallback_path = data_dir / "pairs.jsonl"
    if fallback_path.exists():
        msg = (
            f"WARNING: {scored_path} not found; falling back to {fallback_path}."
        )
        warnings.warn(msg, stacklevel=2)
        print(msg)
        return load_jsonl(fallback_path, StudyPair)
    raise FileNotFoundError(f"Neither {scored_path} nor {fallback_path} exists")


def select_pilot_pairs(
    pairs: list[StudyPair],
    *,
    seed: int = SEED,
    pilot_startups: int = DEFAULT_PILOT_STARTUPS,
) -> list[str]:
    """Select whole startup groups from the test split with pending pairs in all 3 types."""
    if pilot_startups < 1:
        raise ValueError("pilot_startups must be at least 1")

    pending_by_startup: dict[str, list[StudyPair]] = defaultdict(list)
    types_by_startup: dict[str, set[str]] = defaultdict(set)

    for pair in pairs:
        if (
            pair.split == "test"
            and pair.label_source == "pending_llm"
            and not pair.labeled
        ):
            pending_by_startup[pair.startup_id].append(pair)
            types_by_startup[pair.startup_id].add(pair.candidate_type)

    qualifying = sorted(
        sid
        for sid, types in types_by_startup.items()
        if _REQUIRED_TYPES.issubset(types)
    )
    if not qualifying:
        raise ValueError(
            "No test-split startups have pending pairs in all three candidate types"
        )

    rng = random.Random(seed)
    rng.shuffle(qualifying)
    chosen_startups = set(qualifying[: min(pilot_startups, len(qualifying))])

    selected = [
        pair.pair_id
        for sid in sorted(chosen_startups)
        for pair in sorted(pending_by_startup[sid], key=lambda p: p.pair_id)
    ]
    return selected


def run_select(
    *,
    data_dir: Path = DATA_DIR,
    seed: int = SEED,
    pilot_startups: int = DEFAULT_PILOT_STARTUPS,
) -> Path:
    """Select pilot startup groups and write data/pilot_pairs.json."""
    pairs = _load_pairs_for_pilot(data_dir)
    selected_ids = select_pilot_pairs(
        pairs, seed=seed, pilot_startups=pilot_startups
    )
    out_path = data_dir / "pilot_pairs.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(selected_ids, indent=2) + "\n", encoding="utf-8")
    print(
        f"Selected {len(selected_ids)} pilot pairs across up to "
        f"{pilot_startups} test startups -> {out_path}"
    )
    return out_path


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Manage the AI-only pilot pair selection."
    )
    subparsers = parser.add_subparsers(dest="command", required=True)
    select_parser = subparsers.add_parser(
        "select", help="Select whole startup groups from the test split."
    )
    select_parser.add_argument("--data-dir", type=Path, default=DATA_DIR)
    select_parser.add_argument("--seed", type=int, default=SEED)
    select_parser.add_argument(
        "--pilot-startups", type=int, default=DEFAULT_PILOT_STARTUPS
    )

    args = parser.parse_args()
    if args.command == "select":
        run_select(
            data_dir=args.data_dir,
            seed=args.seed,
            pilot_startups=args.pilot_startups,
        )


if __name__ == "__main__":
    main()
