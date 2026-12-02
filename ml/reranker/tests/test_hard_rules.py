"""Offline unit tests for ml.reranker.hard_rules."""

from ml.reranker.hard_rules import evaluate_hard_rules
from ml.reranker.schemas import StudyCandidate, StudyStartup


def _startup(**overrides) -> StudyStartup:
    base = {
        "startup_id": "S0001",
        "name": "Test Venture",
        "sector": "Fintech",
        "stage": "mvp",
        "location": "Lahore",
        "business_model": "Subscription",
        "traction_summary": "10 customers",
        "customer_count": 10,
        "monthly_revenue": 50_000.0,
        "skills": ["python", "payments"],
        "funding_need_min": 2_000_000.0,
        "funding_need_max": 5_000_000.0,
        "team_size": 4,
        "is_registered": True,
        "is_verified": True,
        "offered_salary_min": 100_000.0,
        "offered_salary_max": 200_000.0,
        "work_mode": "onsite",
        "summary": "Fintech startup in Lahore.",
    }
    base.update(overrides)
    return StudyStartup(**base)


def _candidate(**overrides) -> StudyCandidate:
    base = {
        "candidate_id": "M0001",
        "candidate_type": "mentor",
        "sector": "Fintech",
        "stages": ["mvp", "growth"],
        "skills": ["payments"],
        "availability": "open",
        "ticket_min": None,
        "ticket_max": None,
        "location": "Lahore",
        "is_open": True,
        "is_verified": True,
        "summary": "Fintech mentor in Lahore.",
    }
    base.update(overrides)
    return StudyCandidate(**base)


def test_location_mismatch_and_remote_talent_exception():
    startup = _startup(location="Lahore", work_mode="onsite")

    # Mentor and investor never hit location_mismatch.
    mentor_far = _candidate(candidate_type="mentor", location="Karachi")
    investor_far = _candidate(candidate_type="investor", location="Karachi")
    assert evaluate_hard_rules(startup, mentor_far) is None
    assert evaluate_hard_rules(startup, investor_far) is None

    # Onsite talent in a different city hits location_mismatch.
    talent_onsite_far = _candidate(
        candidate_type="talent", location="Karachi", preferred_work_mode="onsite"
    )
    assert evaluate_hard_rules(startup, talent_onsite_far) == (
        0,
        "hard_rule:location_mismatch",
    )

    # Hybrid or remote on either side skips location_mismatch.
    talent_hybrid_far = _candidate(
        candidate_type="talent", location="Karachi", preferred_work_mode="hybrid"
    )
    assert evaluate_hard_rules(startup, talent_hybrid_far) is None

    startup_hybrid = _startup(location="Lahore", work_mode="hybrid")
    assert evaluate_hard_rules(startup_hybrid, talent_onsite_far) is None

    talent_remote = _candidate(
        candidate_type="talent", location="Karachi", preferred_work_mode="remote"
    )
    assert evaluate_hard_rules(startup, talent_remote) is None


def test_candidate_closed_rule():
    startup = _startup()
    assert evaluate_hard_rules(startup, _candidate(is_open=False)) == (
        0,
        "hard_rule:candidate_closed",
    )
    assert evaluate_hard_rules(startup, _candidate(availability="closed")) == (
        0,
        "hard_rule:candidate_closed",
    )


def test_verification_rules_and_talent_skip():
    assert evaluate_hard_rules(
        _startup(is_verified=False), _candidate()
    ) == (0, "hard_rule:startup_not_verified")

    assert evaluate_hard_rules(
        _startup(), _candidate(candidate_type="investor", is_verified=False)
    ) == (0, "hard_rule:candidate_not_verified")

    talent_unverified = _candidate(
        candidate_type="talent", is_verified=False, preferred_work_mode="onsite"
    )
    assert evaluate_hard_rules(_startup(), talent_unverified) is None
