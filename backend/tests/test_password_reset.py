import hashlib
from datetime import timedelta
from types import SimpleNamespace

from conftest import TestSessionLocal
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.models import PasswordResetToken

client = TestClient(app)


def _register(email: str):
    created = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": "SecurePass123!",
            "full_name": "Reset User",
            "consent_accepted": True,
        },
    )
    assert created.status_code == 201, created.text
    return client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "SecurePass123!"},
    ).json()["access_token"]


def _smtp_settings():
    return SimpleNamespace(secret_key=str(2**64) * 2, 
        smtp_host="smtp.example.com",
        smtp_port=587,
        smtp_from_email="no-reply@example.com",
        smtp_username=None,
        smtp_password=None,
        smtp_starttls=True,
        smtp_timeout_seconds=5,
        password_reset_url="https://app.example/reset-password",
    )


def test_forgot_password_is_generic_and_reset_invalidates_old_session(monkeypatch):
    import app.routes.password_reset as password_reset_routes

    sent = []
    monkeypatch.setattr(password_reset_routes, "get_settings", _smtp_settings)
    monkeypatch.setattr(
        password_reset_routes,
        "_send_reset_email",
        lambda email, token: sent.append((email, token)),
    )
    old_access_token = _register("reset-user@example.com")

    existing = client.post(
        "/api/v1/auth/forgot-password", json={"email": "reset-user@example.com"}
    )
    unknown = client.post(
        "/api/v1/auth/forgot-password", json={"email": "unknown@example.com"}
    )

    assert existing.status_code == unknown.status_code == 202
    assert existing.json() == unknown.json()
    assert len(sent) == 1
    assert sent[0][0] == "reset-user@example.com"
    raw_token = sent[0][1]
    with TestSessionLocal() as session:
        record = session.scalar(select(PasswordResetToken))
        assert record.token_hash != raw_token
        assert record.token_hash == hashlib.sha256(raw_token.encode()).hexdigest()
        assert abs(
            record.expires_at - record.created_at - timedelta(minutes=30)
        ) < timedelta(seconds=1)

    reset = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_token, "new_password": "NewSecurePass456!"},
    )
    assert reset.status_code == 204
    assert reset.content == b""
    replay = client.post(
        "/api/v1/auth/reset-password",
        json={"token": raw_token, "new_password": "AnotherSecurePass789!"},
    )
    assert replay.status_code == 400
    assert replay.json() == {"detail": "Reset token is invalid or expired."}
    assert client.get(
        "/api/v1/users/me", headers={"Authorization": f"Bearer {old_access_token}"}
    ).status_code == 401
    assert client.post(
        "/api/v1/auth/login",
        json={"email": "reset-user@example.com", "password": "NewSecurePass456!"},
    ).status_code == 200


def test_forgot_password_replaces_unused_token_and_smtp_failure_is_generic(monkeypatch):
    import app.routes.password_reset as password_reset_routes
    monkeypatch.setattr(password_reset_routes, "RESET_RESEND_COOLDOWN_SECONDS", 0)

    raw_tokens = []
    monkeypatch.setattr(password_reset_routes, "get_settings", _smtp_settings)

    def fail_smtp(_email, token):
        raw_tokens.append(token)
        raise OSError("private SMTP details")

    monkeypatch.setattr(password_reset_routes, "_send_reset_email", fail_smtp)
    _register("replace-reset@example.com")
    responses = [
        client.post(
            "/api/v1/auth/forgot-password", json={"email": "replace-reset@example.com"}
        )
        for _ in range(2)
    ]
    assert all(response.status_code == 202 for response in responses)
    assert responses[0].json() == responses[1].json()
    assert len(raw_tokens) == 2
    with TestSessionLocal() as session:
        records = session.scalars(
            select(PasswordResetToken).order_by(PasswordResetToken.id)
        ).all()
        assert len(records) == 2
        assert records[0].used_at is not None
        assert records[1].used_at is None
    assert "private SMTP details" not in responses[0].text


def test_forgot_password_requires_email_configuration_before_lookup(monkeypatch):
    import app.routes.password_reset as password_reset_routes

    monkeypatch.setattr(
        password_reset_routes,
        "get_settings",
        lambda: SimpleNamespace(secret_key=str(2**64) * 2, 
            smtp_host=None, smtp_from_email=None, password_reset_url=None
        ),
    )
    response = client.post(
        "/api/v1/auth/forgot-password", json={"email": "unknown@example.com"}
    )
    assert response.status_code == 503
    assert response.json() == {"detail": "Password reset email is not configured"}
