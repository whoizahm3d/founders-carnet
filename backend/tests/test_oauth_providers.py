"""Mocked HTTP tests for GitHub and LinkedIn OAuth providers and verification rules."""

import httpx
from conftest import TestSessionLocal
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.models import User
from app.services.oauth import GitHubOAuthProvider, LinkedInOAuthProvider

client = TestClient(app)


def test_github_provider_success_and_first_time_unverified(monkeypatch):
    import app.routes.email_verification as ev_routes
    import app.routes.oauth as oauth_routes

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url == httpx.URL("https://github.com/login/oauth/access_token"):
            return httpx.Response(200, json={"access_token": "gh-token-1"})
        if request.url == httpx.URL("https://api.github.com/user"):
            return httpx.Response(200, json={"id": 901, "name": "Sara Malik"})
        if request.url == httpx.URL("https://api.github.com/user/emails"):
            return httpx.Response(
                200,
                json=[
                    {"email": "secondary@example.com", "primary": False, "verified": True},
                    {"email": "sara.gh@example.com", "primary": True, "verified": True},
                ],
            )
        return httpx.Response(404)

    provider = GitHubOAuthProvider(
        client_id="gh-id",
        client_secret="gh-secret",
        redirect_uri="http://localhost:3000/auth/callback/github",
        transport=httpx.MockTransport(handler),
    )
    monkeypatch.setattr(oauth_routes, "get_oauth_provider", lambda _name: provider)

    sent = []
    monkeypatch.setattr(
        ev_routes,
        "_send_verification_email",
        lambda email, raw_token, raw_code=None: sent.append((email, raw_token, raw_code)),
    )

    state = client.get("/api/v1/auth/github/state").json()["state"]
    res = client.post(
        "/api/v1/auth/github/founder",
        headers={"X-OAuth-State": state},
        json={"authorization_code": "gh-code", "consent_accepted": True},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["user"]["email"] == "sara.gh@example.com"
    assert body["user"]["email_verified"] is False
    assert len(sent) == 1
    assert sent[0][2] is not None and len(sent[0][2]) == 6


def test_github_provider_no_verified_email_returns_readable_401(monkeypatch):
    import app.routes.oauth as oauth_routes

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url == httpx.URL("https://github.com/login/oauth/access_token"):
            return httpx.Response(200, json={"access_token": "gh-token-2"})
        if request.url == httpx.URL("https://api.github.com/user"):
            return httpx.Response(200, json={"id": 902, "login": "noemailuser"})
        if request.url == httpx.URL("https://api.github.com/user/emails"):
            return httpx.Response(
                200,
                json=[{"email": "unverified@example.com", "primary": True, "verified": False}],
            )
        return httpx.Response(404)

    provider = GitHubOAuthProvider(
        client_id="gh-id",
        client_secret="gh-secret",
        redirect_uri="http://localhost:3000/auth/callback/github",
        transport=httpx.MockTransport(handler),
    )
    monkeypatch.setattr(oauth_routes, "get_oauth_provider", lambda _name: provider)

    state = client.get("/api/v1/auth/github/state").json()["state"]
    res = client.post(
        "/api/v1/auth/github/founder",
        headers={"X-OAuth-State": state},
        json={"authorization_code": "gh-code", "consent_accepted": True},
    )
    assert res.status_code == 401
    assert res.json()["detail"] == (
        "GitHub did not share a verified email. Make one public or use another sign-in method."
    )


def test_linkedin_provider_success_missing_email_and_errors(monkeypatch):
    import app.routes.email_verification as ev_routes
    import app.routes.oauth as oauth_routes

    def ok_handler(request: httpx.Request) -> httpx.Response:
        if request.url == httpx.URL("https://www.linkedin.com/oauth/v2/accessToken"):
            return httpx.Response(200, json={"access_token": "li-token-1"})
        if request.url == httpx.URL("https://api.linkedin.com/v2/userinfo"):
            return httpx.Response(
                200,
                json={
                    "sub": "li-sub-1",
                    "email": "asad.li@example.com",
                    "name": "Asad Khan",
                    "email_verified": True,
                },
            )
        return httpx.Response(404)

    ok_provider = LinkedInOAuthProvider(
        client_id="li-id",
        client_secret="li-secret",
        redirect_uri="http://localhost:3000/auth/callback/linkedin",
        transport=httpx.MockTransport(ok_handler),
    )
    monkeypatch.setattr(oauth_routes, "get_oauth_provider", lambda _name: ok_provider)

    sent = []
    monkeypatch.setattr(
        ev_routes,
        "_send_verification_email",
        lambda email, raw_token, raw_code=None: sent.append((email, raw_token, raw_code)),
    )

    state = client.get("/api/v1/auth/linkedin/state").json()["state"]
    res = client.post(
        "/api/v1/auth/linkedin/mentor",
        headers={"X-OAuth-State": state},
        json={"authorization_code": "li-code", "consent_accepted": True},
    )
    assert res.status_code == 201
    assert res.json()["user"]["email_verified"] is False
    assert len(sent) == 1

    # Verify user via code, then second sign-in skips code
    code = sent[0][2]
    token = res.json()["access_token"]
    verify = client.post(
        "/api/v1/auth/verify-email/code",
        json={"code": code},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert verify.status_code == 204

    state2 = client.get("/api/v1/auth/linkedin/state").json()["state"]
    res2 = client.post(
        "/api/v1/auth/linkedin/mentor",
        headers={"X-OAuth-State": state2},
        json={"authorization_code": "li-code", "consent_accepted": True},
    )
    assert res2.status_code == 200
    assert res2.json()["user"]["email_verified"] is True
    assert len(sent) == 1

    # State mismatch returns 400
    bad_state = client.post(
        "/api/v1/auth/linkedin/mentor",
        headers={"X-OAuth-State": "wrong-state"},
        json={"authorization_code": "li-code", "consent_accepted": True},
    )
    assert bad_state.status_code == 400

    # Missing email returns 401
    def no_email_handler(request: httpx.Request) -> httpx.Response:
        if request.url == httpx.URL("https://www.linkedin.com/oauth/v2/accessToken"):
            return httpx.Response(200, json={"access_token": "li-token-2"})
        if request.url == httpx.URL("https://api.linkedin.com/v2/userinfo"):
            return httpx.Response(200, json={"sub": "li-sub-2", "name": "No Email"})
        return httpx.Response(404)

    no_email_provider = LinkedInOAuthProvider(
        client_id="li-id",
        client_secret="li-secret",
        redirect_uri="http://localhost:3000/auth/callback/linkedin",
        transport=httpx.MockTransport(no_email_handler),
    )
    monkeypatch.setattr(oauth_routes, "get_oauth_provider", lambda _name: no_email_provider)
    state3 = client.get("/api/v1/auth/linkedin/state").json()["state"]
    res3 = client.post(
        "/api/v1/auth/linkedin/mentor",
        headers={"X-OAuth-State": state3},
        json={"authorization_code": "li-code", "consent_accepted": True},
    )
    assert res3.status_code == 401

    # Provider 500 returns 503
    def down_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, json={"error": "server_error"})

    down_provider = LinkedInOAuthProvider(
        client_id="li-id",
        client_secret="li-secret",
        redirect_uri="http://localhost:3000/auth/callback/linkedin",
        transport=httpx.MockTransport(down_handler),
    )
    monkeypatch.setattr(oauth_routes, "get_oauth_provider", lambda _name: down_provider)
    state4 = client.get("/api/v1/auth/linkedin/state").json()["state"]
    res4 = client.post(
        "/api/v1/auth/linkedin/mentor",
        headers={"X-OAuth-State": state4},
        json={"authorization_code": "li-code", "consent_accepted": True},
    )
    assert res4.status_code == 503

    with TestSessionLocal() as session:
        user = session.scalar(select(User).where(User.email == "asad.li@example.com"))
        assert user is not None and user.email_verified_at is not None
