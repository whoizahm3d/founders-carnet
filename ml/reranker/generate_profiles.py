"""Generate synthetic startup and candidate profiles for the offline re-ranker study."""

import argparse
import random
from pathlib import Path

from ml.reranker.config import (
    CITIES,
    DATA_DIR,
    EMPLOYMENT_TYPES,
    INVESTOR_TICKET_BY_STAGE,
    NUM_INVESTORS,
    NUM_MENTORS,
    NUM_STARTUPS,
    NUM_TALENT,
    SALARY_BANDS,
    SECTORS,
    SEED,
    SKILLS_BY_SECTOR,
    STAGES,
    WORK_MODES,
)
from ml.reranker.schemas import CandidateType, StudyCandidate, StudyStartup

_BUSINESS_MODELS = (
    "Monthly PKR subscription for SMEs",
    "Per-transaction fee with a monthly base plan",
    "Annual B2B SaaS license",
    "Marketplace commission on completed orders",
)


def _pick_skills(rng: random.Random, sector: str, count: int) -> list[str]:
    pool = list(SKILLS_BY_SECTOR[sector])
    other_sector = rng.choice([s for s in SECTORS if s != sector])
    extra = SKILLS_BY_SECTOR[other_sector][0]
    chosen = rng.sample(pool, k=min(count, len(pool)))
    if rng.random() < 0.25 and extra not in chosen:
        chosen.append(extra)
    return chosen


def generate_startups(
    count: int = NUM_STARTUPS, seed: int = SEED
) -> list[StudyStartup]:
    """Generate synthetic startups with controlled distributions."""
    rng = random.Random(seed)
    startups: list[StudyStartup] = []

    for idx in range(1, count + 1):
        sector = SECTORS[(idx - 1) % len(SECTORS)]
        stage = rng.choices(STAGES, weights=(0.25, 0.35, 0.25, 0.15), k=1)[0]
        city = rng.choices(
            CITIES, weights=(0.30, 0.30, 0.18, 0.07, 0.06, 0.05, 0.04), k=1
        )[0]
        skills = _pick_skills(rng, sector, rng.randint(2, 4))

        # Traction distribution: ensure some startups have traction "none".
        traction_roll = rng.random()
        if stage == "idea" and traction_roll < 0.60 or traction_roll < 0.20:
            customer_count = 0
            monthly_revenue = None
        elif traction_roll < 0.55:
            customer_count = rng.randint(1, 45)
            monthly_revenue = float(rng.choice([0, 25_000, 60_000, 90_000]))
            if monthly_revenue == 0:
                monthly_revenue = None
        elif traction_roll < 0.85:
            customer_count = rng.randint(50, 400)
            monthly_revenue = float(rng.randint(120_000, 900_000))
        else:
            customer_count = rng.randint(500, 3000)
            monthly_revenue = float(rng.randint(1_000_000, 5_000_000))

        # Team size and registration correlate loosely with stage, with exceptions.
        if stage == "idea":
            team_size = rng.randint(1, 4)
            is_registered = rng.random() < 0.25
        elif stage == "mvp":
            team_size = rng.randint(2, 10)
            is_registered = rng.random() < 0.55
        elif stage == "growth":
            team_size = rng.randint(5, 40)
            is_registered = rng.random() < 0.75
        else:
            team_size = rng.randint(15, 180)
            is_registered = rng.random() < 0.85

        is_verified = rng.random() < 0.82
        ticket_low, ticket_high = INVESTOR_TICKET_BY_STAGE[stage]
        funding_min = float(
            rng.randrange(ticket_low, (ticket_low + ticket_high) // 2 + 1, 100_000)
        )
        funding_max = float(
            rng.randrange(int(funding_min), ticket_high + 1, 100_000)
        )

        salary_band_key = rng.choice(tuple(SALARY_BANDS.keys()))
        sal_low, sal_high = SALARY_BANDS[salary_band_key]
        offered_salary_min = float(sal_low)
        offered_salary_max = float(rng.randint((sal_low + sal_high) // 2, sal_high))
        work_mode = rng.choices(WORK_MODES, weights=(0.35, 0.35, 0.30), k=1)[0]
        business_model = rng.choice(_BUSINESS_MODELS)
        traction_summary = (
            "Pre-launch product with no active customers yet."
            if customer_count == 0 and monthly_revenue is None
            else (
                f"{customer_count} active customers and monthly revenue "
                f"PKR {int(monthly_revenue or 0):,}."
            )
        )
        summary = (
            f"Synthetic {sector} startup at {stage} stage in {city} with a team of "
            f"{team_size}, seeking skills in {', '.join(skills)}."
        )

        startups.append(
            StudyStartup(
                startup_id=f"S{idx:04d}",
                name=f"Synthetic Venture {idx:04d}",
                sector=sector,
                stage=stage,
                location=city,
                business_model=business_model,
                traction_summary=traction_summary,
                customer_count=customer_count,
                monthly_revenue=monthly_revenue,
                skills=skills,
                funding_need_min=funding_min,
                funding_need_max=funding_max,
                team_size=team_size,
                is_registered=is_registered,
                is_verified=is_verified,
                offered_salary_min=offered_salary_min,
                offered_salary_max=offered_salary_max,
                work_mode=work_mode,
                summary=summary,
            )
        )

    return startups


def _generate_role_candidates(
    rng: random.Random,
    candidate_type: CandidateType,
    count: int,
    prefix: str,
) -> list[StudyCandidate]:
    candidates: list[StudyCandidate] = []
    for idx in range(1, count + 1):
        sector = SECTORS[(idx - 1) % len(SECTORS)]
        city = CITIES[(idx - 1 + rng.randint(0, 2)) % len(CITIES)]
        num_stages = rng.randint(1, 3)
        stages = rng.sample(STAGES, k=num_stages)
        skills = _pick_skills(rng, sector, rng.randint(2, 4))

        # Include some closed or unopen profiles so hard rules fire.
        avail_roll = rng.random()
        if avail_roll < 0.12:
            availability = "closed"
            is_open = False
        elif avail_roll < 0.28:
            availability = "limited"
            is_open = True
        else:
            availability = "open"
            is_open = rng.random() >= 0.05

        is_verified = True if candidate_type == "talent" else (rng.random() < 0.85)

        ticket_min: float | None = None
        ticket_max: float | None = None
        if candidate_type == "investor":
            ref_stage = stages[0]
            t_low, t_high = INVESTOR_TICKET_BY_STAGE[ref_stage]
            ticket_min = float(t_low)
            ticket_max = float(t_high)

        has_github = False
        years_experience = 0
        expected_salary_min: float | None = None
        expected_salary_max: float | None = None
        preferred_work_mode = None
        employment_type = None

        if candidate_type == "talent":
            has_github = rng.random() < 0.65
            years_experience = rng.randint(0, 15)
            if years_experience == 0:
                band_key = "intern"
            elif years_experience <= 2:
                band_key = "junior"
            elif years_experience <= 5:
                band_key = "mid"
            else:
                band_key = "senior"
            sal_low, sal_high = SALARY_BANDS[band_key]
            expected_salary_min = float(sal_low)
            expected_salary_max = float(sal_high)
            preferred_work_mode = rng.choices(
                WORK_MODES, weights=(0.30, 0.35, 0.35), k=1
            )[0]
            employment_type = (
                "internship"
                if band_key == "intern"
                else rng.choices(EMPLOYMENT_TYPES, weights=(0.75, 0.20, 0.05), k=1)[0]
            )
            summary = (
                f"Talent in {city} focused on {sector} with {years_experience} years "
                f"experience and skills in {', '.join(skills)}."
            )
        elif candidate_type == "investor":
            summary = (
                f"Investor in {city} backing {sector} startups at "
                f"{', '.join(stages)} stages."
            )
        else:
            summary = (
                f"Mentor in {city} advising {sector} teams at "
                f"{', '.join(stages)} stages on {', '.join(skills)}."
            )

        candidates.append(
            StudyCandidate(
                candidate_id=f"{prefix}{idx:04d}",
                candidate_type=candidate_type,
                sector=sector,
                stages=stages,
                skills=skills,
                availability=availability,
                ticket_min=ticket_min,
                ticket_max=ticket_max,
                location=city,
                is_open=is_open,
                is_verified=is_verified,
                summary=summary,
                has_github=has_github,
                years_experience=years_experience,
                expected_salary_min=expected_salary_min,
                expected_salary_max=expected_salary_max,
                preferred_work_mode=preferred_work_mode,
                employment_type=employment_type,
            )
        )
    return candidates


def generate_candidates(
    num_mentors: int = NUM_MENTORS,
    num_investors: int = NUM_INVESTORS,
    num_talent: int = NUM_TALENT,
    seed: int = SEED,
) -> list[StudyCandidate]:
    """Generate synthetic mentor, investor, and talent candidates."""
    rng = random.Random(seed + 101)
    mentors = _generate_role_candidates(rng, "mentor", num_mentors, "M")
    investors = _generate_role_candidates(rng, "investor", num_investors, "I")
    talent = _generate_role_candidates(rng, "talent", num_talent, "T")
    return mentors + investors + talent


def write_profiles(
    output_dir: Path = DATA_DIR,
    seed: int = SEED,
) -> tuple[Path, Path]:
    """Generate and write startups.jsonl and candidates.jsonl to output_dir."""
    output_dir.mkdir(parents=True, exist_ok=True)
    startups = generate_startups(seed=seed)
    candidates = generate_candidates(seed=seed)

    startups_path = output_dir / "startups.jsonl"
    candidates_path = output_dir / "candidates.jsonl"

    with startups_path.open("w", encoding="utf-8") as handle:
        for item in startups:
            handle.write(item.model_dump_json() + "\n")

    with candidates_path.open("w", encoding="utf-8") as handle:
        for item in candidates:
            handle.write(item.model_dump_json() + "\n")

    return startups_path, candidates_path


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate synthetic profiles for the offline re-ranker study."
    )
    parser.add_argument("--output-dir", type=Path, default=DATA_DIR)
    parser.add_argument("--seed", type=int, default=SEED)
    args = parser.parse_args()
    write_profiles(output_dir=args.output_dir, seed=args.seed)


if __name__ == "__main__":
    main()
