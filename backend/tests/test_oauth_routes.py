from datetime import UTC, datetime, timedelta

from conftest import TestSessionLocal
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.models import OAuthLoginState, User
from app.routes.oauth import oauth_state_digest
from app.services.oauth import OAuthAuthenticationError, OAuthProfile

client = TestClient(app)


class FakeProvider:
    def __init__(self, profile=None):
        self.profile = profile or OAuthProfile(
            provider_subject="provider-user-1",
            email="oauth-user@example.com",
            full_name="OAuth User",
            email_verified=True,
        )
        self.calls = 0

    def authenticate(self, _authorization_code):
        self.calls += 1
        return self.profile


def _install_provider(monkeypatch, provider):
    import app.routes.oauth as oauth_routes

    monkeypatch.setattr(oauth_routes, "get_oauth_provider", lambda _name: provider)


def _state(provider_name="google"):
    response = client.get(f"/api/v1/auth/{provider_name}/state")
    assert response.status_code == 200, response.text
    return response.json()["state"]


def _sign_in(provider_name, role, state, code="valid-code"):
    return client.post(
        f"/api/v1/auth/{provider_name}/{role}",
        json={"authorization_code": code, "consent_accepted": True},
        headers={"X-OAuth-State": state},
    )


def test_oauth_state_is_provider_bound_single_use_and_returns_existing_response_shape(
    monkeypatch,
):
    provider = FakeProvider()
    _install_provider(monkeypatch, provider)
    state = _state("google")
    state_hash = oauth_state_digest(state)
    assert state_hash != state
    with TestSessionLocal() as session:
        record = session.scalar(
            select(OAuthLoginState).where(OAuthLoginState.state_hash == state_hash)
        )
        assert record is not None

    wrong_provider = _sign_in("github", "founder", state)
    assert wrong_provider.status_code == 400
    assert provider.calls == 0

    first = _sign_in("google", "founder", state)
    assert first.status_code == 201, first.text
    assert set(first.json()) == {"access_token", "token_type", "user"}
    assert first.json()["user"]["role"] == "founder"

    replay = _sign_in("google", "founder", state)
    assert replay.status_code == 400
    assert provider.calls == 1


def test_oauth_requires_verified_email_and_rejects_cross_role_link(monkeypatch):
    provider = FakeProvider(
        OAuthProfile(
            provider_subject="unverified-subject",
            email="same@example.com",
            full_name="User",
            email_verified=False,
        )
    )
    _install_provider(monkeypatch, provider)
    response = _sign_in("github", "founder", _state("github"))
    assert response.status_code == 401
    assert response.json() == {"detail": "Provider email is not verified"}

    user = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": "same@example.com",
            "password": "SecurePass123!",
            "full_name": "Existing Founder",
            "consent_accepted": True,
        },
    )
    assert user.status_code == 201
    provider.profile = OAuthProfile(
        provider_subject="verified-subject",
        email="same@example.com",
        full_name="Existing Founder",
        email_verified=True,
    )
    conflict = _sign_in("github", "talent", _state("github"))
    assert conflict.status_code == 409
    assert conflict.json() == {
        "detail": {
            "code": "account_exists",
            "role": "founder",
            "message": "OAuth email belongs to another role",
        }
    }


def test_oauth_links_same_role_email_and_reuses_identity(monkeypatch):
    provider = FakeProvider(
        OAuthProfile(
            provider_subject="linked-subject",
            email="linked-founder@example.com",
            full_name="Linked Founder",
            email_verified=True,
        )
    )
    _install_provider(monkeypatch, provider)
    registration = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": "linked-founder@example.com",
            "password": "SecurePass123!",
            "full_name": "Linked Founder",
            "consent_accepted": True,
        },
    )
    assert registration.status_code == 201
    user_id = registration.json()["id"]

    first = _sign_in("github", "founder", _state("github"))
    second = _sign_in("github", "founder", _state("github"))
    assert first.status_code == 200
    assert second.status_code == 200
    assert first.json()["user"]["id"] == second.json()["user"]["id"] == user_id
    assert provider.calls == 2


def test_google_does_not_link_third_party_email_without_google_authority(monkeypatch):
    provider = FakeProvider(
        OAuthProfile(
            provider_subject="google-third-party-subject",
            email="account-owner@example.com",
            full_name="Account Owner",
            email_verified=True,
            email_authoritative=False,
        )
    )
    _install_provider(monkeypatch, provider)
    registration = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": "account-owner@example.com",
            "password": "SecurePass123!",
            "full_name": "Account Owner",
            "consent_accepted": True,
        },
    )
    assert registration.status_code == 201

    response = _sign_in("google", "founder", _state("google"))

    assert response.status_code == 409
    assert response.json() == {"detail": "Google email is not authoritative for account linking"}


def test_oauth_rejects_expired_state_without_calling_provider(monkeypatch):
    provider = FakeProvider()
    _install_provider(monkeypatch, provider)
    state = _state("linkedin")
    state_hash = oauth_state_digest(state)
    with TestSessionLocal() as session:
        record = session.scalar(
            select(OAuthLoginState).where(OAuthLoginState.state_hash == state_hash)
        )
        record.expires_at = datetime.now(UTC).replace(tzinfo=None) - timedelta(seconds=1)
        session.commit()

    response = _sign_in("linkedin", "mentor", state)
    assert response.status_code == 400
    assert provider.calls == 0


def test_oauth_never_links_an_admin_account(monkeypatch):
    provider = FakeProvider(
        OAuthProfile(
            provider_subject="admin-subject",
            email="protected-admin@example.com",
            full_name="Protected Admin",
            email_verified=True,
        )
    )
    _install_provider(monkeypatch, provider)
    created = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": "protected-admin@example.com",
            "password": "SecurePass123!",
            "full_name": "Protected Admin",
            "consent_accepted": True,
        },
    )
    assert created.status_code == 201
    with TestSessionLocal() as session:
        user = session.scalar(
            select(User).where(User.email == "protected-admin@example.com")
        )
        user.role = "admin"
        session.commit()

    response = _sign_in("google", "founder", _state("google"))
    assert response.status_code == 409
    assert response.json() == {
        "detail": {
            "code": "account_exists",
            "role": "admin",
            "message": "OAuth email belongs to another role",
        }
    }


def test_public_oauth_routes_reject_admin_role(monkeypatch):
    provider = FakeProvider()
    _install_provider(monkeypatch, provider)
    state = _state("google")

    response = _sign_in("google", "admin", state)

    assert response.status_code == 422
    assert provider.calls == 0
    with TestSessionLocal() as session:
        assert session.scalar(select(User).where(User.email == provider.profile.email)) is None


def test_oauth_provider_failure_is_sanitized(monkeypatch):
    class FailedProvider(FakeProvider):
        def authenticate(self, _authorization_code):
            raise OAuthAuthenticationError("provider response has private details")

    _install_provider(monkeypatch, FailedProvider())
    response = _sign_in("linkedin", "mentor", _state("linkedin"))
    assert response.status_code == 401
    assert "private details" not in response.text
