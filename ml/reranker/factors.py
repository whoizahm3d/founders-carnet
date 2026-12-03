"""Deterministic factor and feature helpers matching backend/app/services/matching.py."""

from ml.reranker.schemas import StudyCandidate, StudyStartup

_TRACTION_ORDER = {"none": 0, "early": 1, "moderate": 2, "strong": 3}

MATCH_WEIGHTS: dict[str, float] = {
    "sector_fit": 0.25,
    "stage_fit": 0.20,
    "skill_overlap": 0.25,
    "availability_fit": 0.15,
    "ticket_fit": 0.15,
}
SEMANTIC_SIMILARITY_WEIGHT = 0.5


def weighted_match_score(factors: dict[str, float]) -> float:
    """Compute the weighted factor score matching backend weighted_match_score."""
    return round(
        sum(factors[key] * weight for key, weight in MATCH_WEIGHTS.items()), 6
    )


def combined_match_score(
    similarity: float, factors: dict[str, float]
) -> tuple[float, float]:
    """Blend cosine similarity with weighted factors matching backend combined_match_score."""
    normalized_similarity = max(0.0, min(1.0, float(similarity)))
    factor_score = weighted_match_score(factors)
    combined = normalized_similarity * SEMANTIC_SIMILARITY_WEIGHT + factor_score * (
        1.0 - SEMANTIC_SIMILARITY_WEIGHT
    )
    return normalized_similarity, round(combined, 6)


def score_profile(startup: StudyStartup, candidate: StudyCandidate) -> dict[str, float]:
    """Compute the five matching factors using the exact backend formulas."""
    sector = float(
        startup.sector.strip().casefold() == candidate.sector.strip().casefold()
    )
    stage = float(
        startup.stage.casefold() in {value.casefold() for value in candidate.stages}
    )
    startup_skills = {
        value.strip().casefold() for value in startup.skills or [] if value.strip()
    }
    candidate_skills = {
        value.strip().casefold() for value in candidate.skills or [] if value.strip()
    }
    skill = (
        len(startup_skills & candidate_skills) / len(startup_skills | candidate_skills)
        if (startup_skills | candidate_skills)
        else 0.0
    )
    availability = {"open": 1.0, "limited": 0.5, "closed": 0.0}[candidate.availability]

    if candidate.ticket_min is None and candidate.ticket_max is None:
        ticket = 1.0
    elif startup.funding_need_min is None and startup.funding_need_max is None:
        ticket = 0.0
    else:
        startup_min = float(startup.funding_need_min or 0)
        startup_max = float(startup.funding_need_max or startup_min)
        candidate_min = float(candidate.ticket_min or 0)
        candidate_max = float(
            candidate.ticket_max if candidate.ticket_max is not None else candidate_min
        )
        ticket = float(
            max(startup_min, candidate_min) <= min(startup_max, candidate_max)
        )

    return {
        "sector_fit": sector,
        "stage_fit": stage,
        "skill_overlap": round(skill, 6),
        "availability_fit": availability,
        "ticket_fit": ticket,
    }


def compute_salary_fit(startup: StudyStartup, candidate: StudyCandidate) -> float:
    """Return 1.0 when offered and expected salary bands overlap for talent, else 0.0."""
    if candidate.candidate_type != "talent":
        return 0.0
    if (
        startup.offered_salary_min is None
        and startup.offered_salary_max is None
    ) or (
        candidate.expected_salary_min is None
        and candidate.expected_salary_max is None
    ):
        return 0.0
    s_min = float(startup.offered_salary_min or 0)
    s_max = float(
        startup.offered_salary_max if startup.offered_salary_max is not None else s_min
    )
    c_min = float(candidate.expected_salary_min or 0)
    c_max = float(
        candidate.expected_salary_max
        if candidate.expected_salary_max is not None
        else c_min
    )
    return float(max(s_min, c_min) <= min(s_max, c_max))


def compute_work_mode_fit(startup: StudyStartup, candidate: StudyCandidate) -> float:
    """Return 1.0 if same mode, 0.5 if either is hybrid, 0.0 if onsite vs remote."""
    if candidate.candidate_type != "talent" or candidate.preferred_work_mode is None:
        return 0.0
    if startup.work_mode == candidate.preferred_work_mode:
        return 1.0
    if startup.work_mode == "hybrid" or candidate.preferred_work_mode == "hybrid":
        return 0.5
    return 0.0


def compute_traction_level(
    customer_count: int, monthly_revenue: float | None
) -> str:
    """Compute traction level from customer count and monthly revenue (PKR)."""
    if customer_count >= 500:
        customer_level = "strong"
    elif customer_count >= 50:
        customer_level = "moderate"
    elif customer_count >= 1:
        customer_level = "early"
    else:
        customer_level = "none"

    revenue = float(monthly_revenue or 0)
    if revenue >= 1_000_000:
        revenue_level = "strong"
    elif revenue >= 100_000:
        revenue_level = "moderate"
    elif revenue > 0:
        revenue_level = "early"
    else:
        revenue_level = "none"

    if _TRACTION_ORDER[customer_level] >= _TRACTION_ORDER[revenue_level]:
        return customer_level
    return revenue_level
