import hashlib
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

from conftest import TestSessionLocal
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.models import EmailVerificationToken, User

client = TestClient(app)


def _register_and_login(email: str) -> str:
    created = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": "SecurePass123!",
            "full_name": "Verify User",
            "consent_accepted": True,
        },
    )
    assert created.status_code == 201, created.text
    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "SecurePass123!"},
    )
    assert login.status_code == 200, login.text
    return login.json()["access_token"]


def test_register_creates_token_and_calls_mailer(monkeypatch):
    import app.routes.email_verification as ev_routes

    sent = []
    monkeypatch.setattr(
        ev_routes,
        "_send_verification_email",
        lambda email, raw_token: sent.append((email, raw_token)),
    )

    created = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": "verify-reg@example.com",
            "password": "SecurePass123!",
            "full_name": "Verify User",
            "consent_accepted": True,
        },
    )
    assert created.status_code == 201
    assert created.json()["email_verified"] is False
    assert len(sent) == 1
    assert sent[0][0] == "verify-reg@example.com"
    raw_token = sent[0][1]

    with TestSessionLocal() as session:
        record = session.scalar(select(EmailVerificationToken))
        assert record is not None
        assert record.token_hash == hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        assert record.used_at is None
        assert abs(record.expires_at - record.created_at - timedelta(hours=24)) < timedelta(seconds=5)


def test_register_succeeds_when_mailer_fails(monkeypatch):
    import app.routes.email_verification as ev_routes

    def fail_mailer(_email, _raw_token):
        raise OSError("SMTP connection refused")

    monkeypatch.setattr(ev_routes, "_send_verification_email", fail_mailer)

    created = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": "mail-fail@example.com",
            "password": "SecurePass123!",
            "full_name": "Mail Fail User",
            "consent_accepted": True,
        },
    )
    assert created.status_code == 201
    assert "SMTP connection refused" not in created.text


def test_verify_email_success_sets_verified_and_marks_token_used(monkeypatch):
    import app.routes.email_verification as ev_routes

    sent = []
    monkeypatch.setattr(
        ev_routes,
        "_send_verification_email",
        lambda email, raw_token: sent.append((email, raw_token)),
    )
    access = _register_and_login("verify-ok@example.com")
    raw_token = sent[0][1]

    res = client.post("/api/v1/auth/verify-email", json={"token": raw_token})
    assert res.status_code == 204
    assert res.content == b""

    with TestSessionLocal() as session:
        user = session.scalar(select(User).where(User.email == "verify-ok@example.com"))
        token_row = session.scalar(select(EmailVerificationToken))
        assert user is not None
        assert user.email_verified_at is not None
        assert token_row is not None
        assert token_row.used_at is not None

    me = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {access}"})
    assert me.status_code == 200
    assert me.json()["email_verified"] is True


def test_verify_email_invalid_token_returns_400():
    res = client.post(
        "/api/v1/auth/verify-email",
        json={"token": "nonexistent-verification-token-123456"},
    )
    assert res.status_code == 400
    assert res.json() == {"detail": "Verification token is invalid or expired."}


def test_verify_email_expired_token_returns_400(monkeypatch):
    import app.routes.email_verification as ev_routes

    sent = []
    monkeypatch.setattr(
        ev_routes,
        "_send_verification_email",
        lambda email, raw_token: sent.append((email, raw_token)),
    )
    _register_and_login("verify-expired@example.com")
    raw_token = sent[0][1]

    with TestSessionLocal() as session:
        record = session.scalar(select(EmailVerificationToken))
        assert record is not None
        record.expires_at = datetime.now(UTC).replace(tzinfo=None) - timedelta(minutes=1)
        session.commit()

    res = client.post("/api/v1/auth/verify-email", json={"token": raw_token})
    assert res.status_code == 400
    assert res.json() == {"detail": "Verification token is invalid or expired."}


def test_verify_email_reused_token_returns_400(monkeypatch):
    import app.routes.email_verification as ev_routes

    sent = []
    monkeypatch.setattr(
        ev_routes,
        "_send_verification_email",
        lambda email, raw_token: sent.append((email, raw_token)),
    )
    _register_and_login("verify-reuse@example.com")
    raw_token = sent[0][1]

    first = client.post("/api/v1/auth/verify-email", json={"token": raw_token})
    assert first.status_code == 204

    second = client.post("/api/v1/auth/verify-email", json={"token": raw_token})
    assert second.status_code == 400
    assert second.json() == {"detail": "Verification token is invalid or expired."}


def test_resend_verification_for_unverified_invalidates_old_and_returns_202(monkeypatch):
    import app.routes.email_verification as ev_routes
    monkeypatch.setattr(ev_routes, "RESEND_COOLDOWN_SECONDS", 0)

    sent = []
    monkeypatch.setattr(
        ev_routes,
        "_send_verification_email",
        lambda email, raw_token: sent.append((email, raw_token)),
    )
    access = _register_and_login("resend-unverified@example.com")
    assert len(sent) == 1

    res = client.post(
        "/api/v1/auth/resend-verification",
        headers={"Authorization": f"Bearer {access}"},
    )
    assert res.status_code == 202
    assert len(sent) == 2

    with TestSessionLocal() as session:
        rows = session.scalars(
            select(EmailVerificationToken).order_by(EmailVerificationToken.id)
        ).all()
        assert len(rows) == 2
        assert rows[0].used_at is not None
        assert rows[1].used_at is None


def test_resend_verification_for_verified_returns_204(monkeypatch):
    import app.routes.email_verification as ev_routes

    sent = []
    monkeypatch.setattr(
        ev_routes,
        "_send_verification_email",
        lambda email, raw_token: sent.append((email, raw_token)),
    )
    access = _register_and_login("resend-verified@example.com")
    raw_token = sent[0][1]

    assert client.post("/api/v1/auth/verify-email", json={"token": raw_token}).status_code == 204

    res = client.post(
        "/api/v1/auth/resend-verification",
        headers={"Authorization": f"Bearer {access}"},
    )
    assert res.status_code == 204
    assert len(sent) == 1


def test_first_time_oauth_user_requires_code_verification(monkeypatch):
    import app.routes.email_verification as ev_routes
    import app.routes.oauth as oauth_routes

    sent = []
    monkeypatch.setattr(
        ev_routes,
        "_send_verification_email",
        lambda email, raw_token, raw_code=None: sent.append((email, raw_token, raw_code)),
    )

    class FakeGoogleProvider:
        def authenticate(self, _code: str):
            return SimpleNamespace(
                provider_subject="google-sub-123",
                email="oauth-verified@gmail.com",
                full_name="OAuth User",
                email_verified=True,
                email_authoritative=True,
            )

    monkeypatch.setattr(oauth_routes, "get_oauth_provider", lambda _name: FakeGoogleProvider())

    state_res = client.get("/api/v1/auth/google/state")
    assert state_res.status_code == 200
    state = state_res.json()["state"]

    sign_in = client.post(
        "/api/v1/auth/google/founder",
        headers={"X-OAuth-State": state},
        json={"authorization_code": "fake-code-123", "consent_accepted": True},
    )
    assert sign_in.status_code == 201
    body = sign_in.json()
    assert body["user"]["email_verified"] is False
    assert len(sent) == 1
    assert sent[0][2] is not None and len(sent[0][2]) == 6

    me = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {body['access_token']}"},
    )
    assert me.status_code == 200
    assert me.json()["email_verified"] is False


def test_users_me_exposes_email_verified(monkeypatch):
    import app.routes.email_verification as ev_routes

    sent = []
    monkeypatch.setattr(
        ev_routes,
        "_send_verification_email",
        lambda email, raw_token: sent.append((email, raw_token)),
    )
    access = _register_and_login("me-verified@example.com")

    before = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {access}"})
    assert before.status_code == 200
    assert before.json()["email_verified"] is False

    assert client.post("/api/v1/auth/verify-email", json={"token": sent[0][1]}).status_code == 204

    after = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {access}"})
    assert after.status_code == 200
    assert after.json()["email_verified"] is True
