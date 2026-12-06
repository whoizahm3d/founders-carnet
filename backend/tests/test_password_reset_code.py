"""Tests for 6-digit password reset code flow (FR-22, NFR-4)."""

from datetime import UTC, datetime, timedelta

from conftest import TestSessionLocal
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.config import get_settings
from app.main import app
from app.models import ConsentRecord, OAuthIdentity, PasswordResetCode, User
from app.rate_limiter import limiter
from app.routes.password_reset import _hash_reset_code
from app.security import hash_password

client = TestClient(app)


def _configure_smtp(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "smtp_host", "smtp.example.test")
    monkeypatch.setattr(settings, "smtp_from_email", "no-reply@example.test")
    monkeypatch.setattr(settings, "password_reset_url", "http://localhost:3000/reset-password")


def _register_password_user(email: str, password: str = "InitialPass123!") -> None:
    res = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": password,
            "full_name": "Ali Ahmad",
            "consent_accepted": True,
        },
    )
    assert res.status_code == 201, res.text


def test_reset_code_success_and_session_invalidation(monkeypatch):
    import app.routes.password_reset as pr_routes

    _configure_smtp(monkeypatch)
    sent: list[tuple[str, str, str | None]] = []
    monkeypatch.setattr(
        pr_routes,
        "_send_reset_email",
        lambda email, raw_token, raw_code=None: sent.append((email, raw_token, raw_code)),
    )

    email = "reset-ok@example.com"
    _register_password_user(email)

    forgot = client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert forgot.status_code == 202
    assert len(sent) == 1
    raw_code = sent[0][2]
    assert raw_code is not None and len(raw_code) == 6 and raw_code.isdigit()

    with TestSessionLocal() as session:
        row = session.scalar(select(PasswordResetCode))
        assert row is not None
        assert row.code_hash == _hash_reset_code(raw_code)
        assert row.code_hash != raw_code

    reset = client.post(
        "/api/v1/auth/reset-password/code",
        json={"email": email, "code": raw_code, "new_password": "UpdatedPass123!"},
    )
    assert reset.status_code == 204

    old_login = client.post("/api/v1/auth/login", json={"email": email, "password": "InitialPass123!"})
    assert old_login.status_code == 401
    new_login = client.post("/api/v1/auth/login", json={"email": email, "password": "UpdatedPass123!"})
    assert new_login.status_code == 200


def test_reset_code_wrong_expired_and_no_enumeration(monkeypatch):
    import app.routes.password_reset as pr_routes

    _configure_smtp(monkeypatch)
    sent: list[tuple[str, str, str | None]] = []
    monkeypatch.setattr(
        pr_routes,
        "_send_reset_email",
        lambda email, raw_token, raw_code=None: sent.append((email, raw_token, raw_code)),
    )

    unknown = client.post("/api/v1/auth/forgot-password", json={"email": "nobody@example.com"})
    assert unknown.status_code == 202
    assert len(sent) == 0

    unknown_reset = client.post(
        "/api/v1/auth/reset-password/code",
        json={"email": "nobody@example.com", "code": "123456", "new_password": "UpdatedPass123!"},
    )
    assert unknown_reset.status_code == 400

    email = "reset-wrong@example.com"
    _register_password_user(email)
    assert client.post("/api/v1/auth/forgot-password", json={"email": email}).status_code == 202
    raw_code = sent[0][2]
    wrong = "000000" if raw_code != "000000" else "999999"

    bad = client.post(
        "/api/v1/auth/reset-password/code",
        json={"email": email, "code": wrong, "new_password": "UpdatedPass123!"},
    )
    assert bad.status_code == 400
    assert bad.json()["detail"] == unknown_reset.json()["detail"]

    with TestSessionLocal() as session:
        row = session.scalar(select(PasswordResetCode))
        assert row is not None
        row.expires_at = datetime.now(UTC).replace(tzinfo=None) - timedelta(minutes=1)
        session.commit()

    expired = client.post(
        "/api/v1/auth/reset-password/code",
        json={"email": email, "code": raw_code, "new_password": "UpdatedPass123!"},
    )
    assert expired.status_code == 400


def test_reset_code_lockout_after_five_wrong_attempts(monkeypatch):
    import app.routes.password_reset as pr_routes

    _configure_smtp(monkeypatch)
    sent: list[tuple[str, str, str | None]] = []
    monkeypatch.setattr(
        pr_routes,
        "_send_reset_email",
        lambda email, raw_token, raw_code=None: sent.append((email, raw_token, raw_code)),
    )

    email = "reset-lock@example.com"
    _register_password_user(email)
    client.post("/api/v1/auth/forgot-password", json={"email": email})
    raw_code = sent[0][2]
    wrong = "000000" if raw_code != "000000" else "999999"

    for _ in range(5):
        res = client.post(
            "/api/v1/auth/reset-password/code",
            json={"email": email, "code": wrong, "new_password": "UpdatedPass123!"},
        )
        assert res.status_code == 400

    locked = client.post(
        "/api/v1/auth/reset-password/code",
        json={"email": email, "code": raw_code, "new_password": "UpdatedPass123!"},
    )
    assert locked.status_code == 400


def test_reset_code_resend_invalidates_old_and_enforces_cooldown(monkeypatch):
    import app.routes.password_reset as pr_routes

    _configure_smtp(monkeypatch)
    sent: list[tuple[str, str, str | None]] = []
    monkeypatch.setattr(
        pr_routes,
        "_send_reset_email",
        lambda email, raw_token, raw_code=None: sent.append((email, raw_token, raw_code)),
    )

    email = "reset-resend@example.com"
    _register_password_user(email)
    client.post("/api/v1/auth/forgot-password", json={"email": email})
    first_code = sent[0][2]

    # Within 60s cooldown: generic 202 returned without sending a second email
    within_cooldown = client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert within_cooldown.status_code == 202
    assert len(sent) == 1

    # Age first code past 60s
    with TestSessionLocal() as session:
        row = session.scalar(select(PasswordResetCode))
        assert row is not None
        row.created_at = datetime.now(UTC).replace(tzinfo=None) - timedelta(seconds=61)
        session.commit()

    after_cooldown = client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert after_cooldown.status_code == 202
    assert len(sent) == 2
    second_code = sent[1][2]

    # Old code is invalidated
    old_res = client.post(
        "/api/v1/auth/reset-password/code",
        json={"email": email, "code": first_code, "new_password": "UpdatedPass123!"},
    )
    assert old_res.status_code == 400

    # New code works
    new_res = client.post(
        "/api/v1/auth/reset-password/code",
        json={"email": email, "code": second_code, "new_password": "UpdatedPass123!"},
    )
    assert new_res.status_code == 204


def test_reset_code_oauth_only_account_sends_provider_notice(monkeypatch):
    import app.routes.password_reset as pr_routes

    _configure_smtp(monkeypatch)
    notices: list[tuple[str, str]] = []
    monkeypatch.setattr(
        pr_routes,
        "_send_oauth_notice_email",
        lambda email, provider_label: notices.append((email, provider_label)),
    )

    with TestSessionLocal() as session:
        user = User(
            email="oauth-only@gmail.com",
            full_name="OAuth Only",
            hashed_password=hash_password("unused-random-secret"),
            role="founder",
            is_active=True,
        )
        session.add(user)
        session.flush()
        session.add(
            ConsentRecord(
                user_id=user.id,
                consent_type="non_essential_processing",
                consent_version="registration-v1",
                source="google_registration",
            )
        )
        session.add(
            OAuthIdentity(
                user_id=user.id,
                provider="google",
                provider_subject="google-only-sub",
            )
        )
        session.commit()

    res = client.post("/api/v1/auth/forgot-password", json={"email": "oauth-only@gmail.com"})
    assert res.status_code == 202
    assert notices == [("oauth-only@gmail.com", "Google")]


def test_reset_code_rate_limit(monkeypatch):
    _configure_smtp(monkeypatch)
    limiter.enabled = True
    try:
        statuses = []
        for _ in range(15):
            r = client.post(
                "/api/v1/auth/reset-password/code",
                json={"email": "rl@example.com", "code": "123456", "new_password": "UpdatedPass123!"},
            )
            statuses.append(r.status_code)
        assert 429 in statuses
    finally:
        limiter.enabled = False
