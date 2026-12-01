"""Pure hard-rule checks applied before any LLM labeling call."""

from ml.reranker.schemas import StudyCandidate, StudyStartup


def check_location_mismatch(
    startup: StudyStartup, candidate: StudyCandidate
) -> tuple[int, str] | None:
    """Return hard-rule label 0 only for onsite talent in a different city."""
    if candidate.candidate_type != "talent":
        return None
    if startup.work_mode != "onsite" or candidate.preferred_work_mode != "onsite":
        return None
    if startup.location.strip().casefold() == candidate.location.strip().casefold():
        return None
    return (0, "hard_rule:location_mismatch")


def check_candidate_closed(candidate: StudyCandidate) -> tuple[int, str] | None:
    """Return hard-rule label 0 if candidate is not open or availability is closed."""
    if not candidate.is_open or candidate.availability == "closed":
        return (0, "hard_rule:candidate_closed")
    return None


def check_verification(
    startup: StudyStartup, candidate: StudyCandidate
) -> tuple[int, str] | None:
    """Return hard-rule label 0 if startup or non-talent candidate is unverified."""
    if not startup.is_verified:
        return (0, "hard_rule:startup_not_verified")
    if candidate.candidate_type in ("mentor", "investor") and not candidate.is_verified:
        return (0, "hard_rule:candidate_not_verified")
    return None


def evaluate_hard_rules(
    startup: StudyStartup, candidate: StudyCandidate
) -> tuple[int, str] | None:
    """Apply all hard rules in fixed order and return (0, reason) or None."""
    for result in (
        check_location_mismatch(startup, candidate),
        check_candidate_closed(candidate),
        check_verification(startup, candidate),
    ):
        if result is not None:
            return result
    return None
