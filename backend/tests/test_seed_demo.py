import pytest
from sqlalchemy import func, select

from app.demo_seed import seed_demo
from app.feature_models import (
    JobApplication,
    JobListing,
    MatchRecord,
    ProfileVerification,
    ReadinessAssessment,
    VerificationAppeal,
)
from app.models import FounderProfile, Startup, User
from conftest import TestSessionLocal


def test_demo_seed_is_repeatable_and_has_dashboard_states():
    with TestSessionLocal() as session:
        seed_demo(session, "Demo-Password-123")
        first_counts = _counts(session)
        seed_demo(session, "Demo-Password-123")
        assert _counts(session) == first_counts

        hamza = session.scalar(select(User).where(User.email == "hamza@example.com"))
        assert hamza is not None and hamza.role == "talent"
        assert session.scalar(select(func.count()).select_from(User)) == 10
        assert session.scalar(select(func.count()).select_from(Startup)) == 7
        assert session.scalar(select(func.count()).select_from(ReadinessAssessment)) == 3
        assert session.scalar(select(func.count()).select_from(VerificationAppeal)) == 1
        assert session.scalar(select(func.count()).select_from(MatchRecord).where(MatchRecord.request_status == "accepted")) == 1
        accepted = session.scalar(select(JobApplication).where(JobApplication.status == "accepted"))
        assert accepted is not None
        assert session.scalar(select(func.count()).select_from(JobListing)) == 3
        assert session.scalar(select(func.count()).select_from(FounderProfile)) == 7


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
        for model in (User, FounderProfile, Startup, JobListing, JobApplication, MatchRecord, ProfileVerification, VerificationAppeal, ReadinessAssessment)
    )
