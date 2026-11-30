import httpx
import pytest

from app.services.oauth import (
    GitHubOAuthProvider,
    GoogleOAuthProvider,
    LinkedInOAuthProvider,
)


def _provider(provider_type, handler):
    return provider_type(
        client_id="test-client",
        client_secret="test-secret",
        redirect_uri="https://client.example/callback",
        transport=httpx.MockTransport(handler),
    )


def test_google_exchanges_code_and_requires_verified_email():
    def handler(request):
        if request.url.path == "/token":
            return httpx.Response(200, json={"access_token": "temporary-token"})
        return httpx.Response(
            200,
            json={
                "sub": "google-subject",
                "email": "founder@example.com",
                "name": "Founder",
                "email_verified": True,
            },
        )

    provider = _provider(GoogleOAuthProvider, handler)

    identity = provider.authenticate("one-time-code")

    assert identity.provider_subject == "google-subject"
    assert identity.email == "founder@example.com"
    assert identity.email_verified is True


def test_google_marks_only_gmail_or_workspace_email_authoritative_for_linking():
    cases = [
        ({"sub": "gmail", "email": "person@gmail.com", "email_verified": True}, True),
        (
            {
                "sub": "workspace",
                "email": "person@company.example",
                "email_verified": True,
                "hd": "company.example",
            },
            True,
        ),
        (
            {
                "sub": "external",
                "email": "person@external.example",
                "email_verified": True,
            },
            False,
        ),
    ]
    for payload, expected in cases:
        provider = _provider(
            GoogleOAuthProvider,
            lambda request, identity=payload: httpx.Response(
                200,
                json={"access_token": "temporary-token"}
                if request.url.path == "/token"
                else identity,
            ),
        )

        identity = provider.authenticate("one-time-code")

        assert identity.email_verified is True
        assert identity.email_authoritative is expected


def test_github_uses_only_verified_primary_email():
    def handler(request):
        if request.url.path == "/login/oauth/access_token":
            return httpx.Response(200, json={"access_token": "temporary-token"})
        if request.url.path == "/user":
            return httpx.Response(200, json={"id": 42, "login": "founder", "name": None})
        return httpx.Response(
            200,
            json=[
                {"email": "old@example.com", "primary": True, "verified": False},
                {"email": "verified@example.com", "primary": True, "verified": True},
            ],
        )

    provider = _provider(GitHubOAuthProvider, handler)
    identity = provider.authenticate("one-time-code")

    assert identity.provider_subject == "42"
    assert identity.email == "verified@example.com"
    assert identity.email_verified is True


@pytest.mark.parametrize(
    "provider_type, token_path, userinfo_path, payload",
    [
        (
            GoogleOAuthProvider,
            "/token",
            "/userinfo",
            {"sub": "subject", "email": "user@example.com", "email_verified": False},
        ),
        (
            LinkedInOAuthProvider,
            "/oauth/v2/accessToken",
            "/v2/userinfo",
            {"sub": "subject", "email": "user@example.com"},
        ),
    ],
)
def test_oidc_providers_mark_unverified_or_missing_email_claim(
    provider_type, token_path, userinfo_path, payload
):
    def handler(request):
        if request.url.path == token_path:
            return httpx.Response(200, json={"access_token": "temporary-token"})
        return httpx.Response(200, json=payload)

    provider = _provider(provider_type, handler)
    identity = provider.authenticate("one-time-code")
    assert identity.email_verified is False
