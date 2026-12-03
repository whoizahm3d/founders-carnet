"""Match text builders mirroring backend/app/services/matching.py."""

from ml.reranker.schemas import StudyCandidate, StudyStartup


def startup_match_text(startup: StudyStartup) -> str:
    """Build startup match text matching backend startup_match_text."""
    return " ".join(
        (
            startup.name,
            startup.summary,
            startup.sector,
            startup.stage,
            startup.business_model,
            startup.traction_summary,
            startup.location,
            " ".join(startup.skills or []),
        )
    )


def profile_match_text(candidate: StudyCandidate) -> str:
    """Build candidate match text matching backend profile_match_text."""
    return " ".join(
        (
            candidate.sector,
            " ".join(candidate.stages or []),
            " ".join(candidate.skills or []),
            candidate.availability,
            candidate.location,
            candidate.summary,
        )
    )


def apply_e5_prefix(text: str, model_name: str, *, role: str = "passage") -> str:
    """Apply the E5 passage or query prefix when using multilingual-e5 models."""
    prefix = "query: " if role == "query" else "passage: "
    if model_name.startswith("intfloat/multilingual-e5") and not text.casefold().startswith(
        ("query: ", "passage: ")
    ):
        return prefix + text
    return text
