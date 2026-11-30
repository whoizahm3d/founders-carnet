import time

import pytest
from conftest import TestSessionLocal
from sqlalchemy import func, select

from app.demo_seed import seed_demo
from app.feature_models import (
    EcosystemProfile,
    JobApplication,
    JobListing,
    MatchRecord,
    ProfileVerification,
    ReadinessAssessment,
    VerificationAppeal,
)
from app.models import FounderProfile, Startup, User


class DemoEncoder:
    model_name = "test-demo-embedding-model"

    def encode(self, texts):
        return tuple((1.0, 0.0) for _ in texts)


def test_demo_seed_is_repeatable_and_has_dashboard_states():
    with TestSessionLocal() as session:
        seed_demo(session, "Demo-Password-123", encoder=DemoEncoder())
        first_counts = _counts(session)
        seed_demo(session, "Demo-Password-123", encoder=DemoEncoder())
        assert _counts(session) == first_counts

        hamza = session.scalar(select(User).where(User.email == "hamza@example.com"))
        assert hamza is not None and hamza.role == "talent"
        roles = set(session.scalars(select(User.role)).all())
        assert roles == {"founder", "talent", "mentor", "investor", "admin"}
        assert session.scalar(select(func.count()).select_from(User)) == 11
        assert session.scalar(select(func.count()).select_from(Startup)) == 7
        assert session.scalar(select(func.count()).select_from(ReadinessAssessment)) == 3
        assert session.scalar(select(func.count()).select_from(VerificationAppeal)) == 1
        assert session.scalar(select(func.count()).select_from(MatchRecord).where(MatchRecord.request_status == "accepted")) == 1
        accepted = session.scalar(select(JobApplication).where(JobApplication.status == "accepted"))
        assert accepted is not None
        assert session.scalar(select(func.count()).select_from(JobListing)) == 3
        assert session.scalar(select(func.count()).select_from(FounderProfile)) == 7
        candidates = session.scalars(select(EcosystemProfile)).all()
        assert len(candidates) == 3
        assert {profile.location for profile in candidates} == {"Karachi", "Lahore"}
        assert all(profile.availability in {"open", "limited", "closed"} for profile in candidates)
        assert all(profile.embedding is not None for profile in candidates)
        assert all(profile.embedding_model == DemoEncoder.model_name for profile in candidates)
        sana = session.scalar(select(User).where(User.email == "sana@example.com"))
        investor_profile = session.scalar(
            select(EcosystemProfile).where(EcosystemProfile.user_id == sana.id)
        )
        assert investor_profile.ticket_min == 2_500_000
        assert investor_profile.ticket_max == 10_000_000
        bilal_startup = session.scalar(
            select(Startup).where(Startup.name == "Munshi Books")
        )
        readiness = session.scalar(
            select(ReadinessAssessment).where(
                ReadinessAssessment.startup_id == bilal_startup.id
            )
        )
        assert readiness.rubric_version == "readiness-v1"
        assert readiness.result["overall_score"] == 3.1
        assert readiness.result["rubric_version"] == "readiness-v1"


def test_seeded_city_candidates_are_returned_by_startup_match_route():
    from fastapi.testclient import TestClient

    from app.main import app
    from app.services.feature_ai import get_encoder

    encoder = DemoEncoder()
    app.dependency_overrides[get_encoder] = lambda: encoder
    try:
        with TestSessionLocal() as session:
            seed_demo(session, "Demo-Password-123", encoder=encoder)
            startup_id = session.scalar(
                select(Startup.id).where(Startup.name == "Munshi Books")
            )
        client = TestClient(app)
        login = client.post(
            "/api/v1/auth/login",
            json={"email": "bilal@example.com", "password": "Demo-Password-123"},
        )
        assert login.status_code == 200, login.text
        started_at = time.perf_counter()
        response = client.get(
            f"/api/v1/matching/startups/{startup_id}",
            headers={"Authorization": f"Bearer {login.json()['access_token']}"},
        )
        response_seconds = time.perf_counter() - started_at
        assert response.status_code == 200, response.text
        assert response_seconds < 2.0
        assert {item["candidate_role"] for item in response.json()} == {"mentor", "investor"}
        assert all(item["contact_email"] is None for item in response.json())
        assert all("candidate_name" not in item for item in response.json())
        history = client.get(
            f"/api/v1/startups/{startup_id}/readiness",
            headers={"Authorization": f"Bearer {login.json()['access_token']}"},
        )
        assert history.status_code == 200, history.text
        assert history.json()[0]["rubric_version"] == "readiness-v1"
    finally:
        app.dependency_overrides.pop(get_encoder, None)


def test_demo_seed_refuses_short_password_without_creating_users():
    with TestSessionLocal() as session:
        with pytest.raises(ValueError, match="12 characters"):
            seed_demo(session, "short")
        assert session.scalar(select(func.count()).select_from(User)) == 0


def test_seed_cli_fails_when_password_is_missing(monkeypatch, capsys):
    import importlib.util
    from pathlib import Path

    script = Path(__file__).resolve().parents[2] / "scripts" / "seed_demo.py"
    spec = importlib.util.spec_from_file_location("seed_demo_cli", script)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    monkeypatch.delenv("DEMO_SEED_PASSWORD", raising=False)
    assert module.main() == 2
    assert "DEMO_SEED_PASSWORD is required" in capsys.readouterr().err


def _counts(session):
    return tuple(
        session.scalar(select(func.count()).select_from(model))
        for model in (User, FounderProfile, Startup, JobListing, JobApplication, MatchRecord, ProfileVerification, VerificationAppeal, ReadinessAssessment, EcosystemProfile)
    )
