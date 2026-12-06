"""Tests for 6-digit email verification code flow (FR-22, NFR-4)."""

from datetime import UTC, datetime, timedelta

from conftest import TestSessionLocal
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.models import EmailVerificationCode
from app.rate_limiter import limiter
from app.routes.email_verification import _hash_verification_code

client = TestClient(app)


def _register_and_login_with_capture(monkeypatch, email: str) -> tuple[str, list[tuple[str, str, str | None]]]:
    import app.routes.email_verification as ev_routes

    sent: list[tuple[str, str, str | None]] = []
    monkeypatch.setattr(
        ev_routes,
        "_send_verification_email",
        lambda to_email, raw_token, raw_code=None: sent.append((to_email, raw_token, raw_code)),
    )
    created = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": "SecurePass123!",
            "full_name": "Ali Ahmad",
            "consent_accepted": True,
        },
    )
    assert created.status_code == 201, created.text
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "SecurePass123!"},
    )
    assert login.status_code == 200, login.text
    return login.json()["access_token"], sent


def test_verify_code_success(monkeypatch):
    access, sent = _register_and_login_with_capture(monkeypatch, "code-ok@example.com")
    assert len(sent) == 1
    raw_code = sent[0][2]
    assert raw_code is not None and len(raw_code) == 6 and raw_code.isdigit()

    with TestSessionLocal() as session:
        row = session.scalar(select(EmailVerificationCode))
        assert row is not None
        assert row.code_hash == _hash_verification_code(raw_code)
        assert row.code_hash != raw_code

    res = client.post(
        "/api/v1/auth/verify-email/code",
        json={"code": raw_code},
        headers={"Authorization": f"Bearer {access}"},
    )
    assert res.status_code == 204

    me = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {access}"})
    assert me.status_code == 200
    assert me.json()["email_verified"] is True


def test_verify_code_wrong_code_returns_400(monkeypatch):
    access, sent = _register_and_login_with_capture(monkeypatch, "code-wrong@example.com")
    raw_code = sent[0][2]
    wrong = "000000" if raw_code != "000000" else "999999"

    res = client.post(
        "/api/v1/auth/verify-email/code",
        json={"code": wrong},
        headers={"Authorization": f"Bearer {access}"},
    )
    assert res.status_code == 400


def test_verify_code_expired_returns_400(monkeypatch):
    access, sent = _register_and_login_with_capture(monkeypatch, "code-exp@example.com")
    raw_code = sent[0][2]

    with TestSessionLocal() as session:
        row = session.scalar(select(EmailVerificationCode))
        assert row is not None
        row.expires_at = datetime.now(UTC).replace(tzinfo=None) - timedelta(minutes=1)
        session.commit()

    res = client.post(
        "/api/v1/auth/verify-email/code",
        json={"code": raw_code},
        headers={"Authorization": f"Bearer {access}"},
    )
    assert res.status_code == 400


def test_verify_code_lockout_after_five_wrong_attempts(monkeypatch):
    access, sent = _register_and_login_with_capture(monkeypatch, "code-lock@example.com")
    raw_code = sent[0][2]
    wrong = "000000" if raw_code != "000000" else "999999"

    for _ in range(5):
        res = client.post(
            "/api/v1/auth/verify-email/code",
            json={"code": wrong},
            headers={"Authorization": f"Bearer {access}"},
        )
        assert res.status_code == 400

    # Even the real code now fails because the 5th wrong attempt invalidated it
    res_real = client.post(
        "/api/v1/auth/verify-email/code",
        json={"code": raw_code},
        headers={"Authorization": f"Bearer {access}"},
    )
    assert res_real.status_code == 400


def test_resend_invalidates_old_code_and_enforces_cooldown(monkeypatch):
    access, sent = _register_and_login_with_capture(monkeypatch, "code-resend@example.com")
    first_code = sent[0][2]

    # Immediate resend hits 60-second cooldown
    too_soon = client.post(
        "/api/v1/auth/verify-email/code/resend",
        headers={"Authorization": f"Bearer {access}"},
    )
    assert too_soon.status_code == 429

    # Age the first code past 60s
    with TestSessionLocal() as session:
        row = session.scalar(select(EmailVerificationCode))
        assert row is not None
        row.created_at = datetime.now(UTC).replace(tzinfo=None) - timedelta(seconds=61)
        session.commit()

    resend = client.post(
        "/api/v1/auth/verify-email/code/resend",
        headers={"Authorization": f"Bearer {access}"},
    )
    assert resend.status_code == 202
    assert len(sent) == 2
    second_code = sent[1][2]

    # Old code is invalidated
    old_res = client.post(
        "/api/v1/auth/verify-email/code",
        json={"code": first_code},
        headers={"Authorization": f"Bearer {access}"},
    )
    assert old_res.status_code == 400

    # New code succeeds
    new_res = client.post(
        "/api/v1/auth/verify-email/code",
        json={"code": second_code},
        headers={"Authorization": f"Bearer {access}"},
    )
    assert new_res.status_code == 204


def test_verify_code_already_verified_returns_204(monkeypatch):
    access, sent = _register_and_login_with_capture(monkeypatch, "code-already@example.com")
    raw_code = sent[0][2]

    first = client.post(
        "/api/v1/auth/verify-email/code",
        json={"code": raw_code},
        headers={"Authorization": f"Bearer {access}"},
    )
    assert first.status_code == 204

    again = client.post(
        "/api/v1/auth/verify-email/code",
        json={"code": "123456"},
        headers={"Authorization": f"Bearer {access}"},
    )
    assert again.status_code == 204

    resend_again = client.post(
        "/api/v1/auth/verify-email/code/resend",
        headers={"Authorization": f"Bearer {access}"},
    )
    assert resend_again.status_code == 204


def test_verify_code_rate_limit(monkeypatch):
    access, sent = _register_and_login_with_capture(monkeypatch, "code-rl@example.com")
    raw_code = sent[0][2]

    limiter.enabled = True
    try:
        statuses = []
        for _ in range(15):
            r = client.post(
                "/api/v1/auth/verify-email/code",
                json={"code": raw_code},
                headers={"Authorization": f"Bearer {access}"},
            )
            statuses.append(r.status_code)
        assert 429 in statuses
    finally:
        limiter.enabled = False


def test_resend_returns_503_when_smtp_fails(monkeypatch):
    import app.routes.email_verification as ev_routes

    access, _sent = _register_and_login_with_capture(monkeypatch, "code-smtp-fail@example.com")

    with TestSessionLocal() as session:
        row = session.scalar(select(EmailVerificationCode))
        assert row is not None
        row.created_at = datetime.now(UTC).replace(tzinfo=None) - timedelta(seconds=61)
        session.commit()

    def boom(_email, _token, _code=None):
        raise OSError("SMTP connection refused")

    monkeypatch.setattr(ev_routes, "_send_verification_email", boom)

    res = client.post(
        "/api/v1/auth/verify-email/code/resend",
        headers={"Authorization": f"Bearer {access}"},
    )
    assert res.status_code == 503
    assert res.json()["detail"] == "We could not send the email. Try again in a moment."
