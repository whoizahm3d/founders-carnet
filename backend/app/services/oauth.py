"""Short-lived OAuth code exchanges and minimal verified identity parsing (NFR-4, NFR-8)."""

from dataclasses import dataclass
from typing import Protocol

import httpx

from app.config import Settings, get_settings


@dataclass(frozen=True)
class OAuthProfile:
    provider_subject: str
    email: str
    full_name: str
    email_verified: bool
    email_authoritative: bool = True


class OAuthProvider(Protocol):
    def authenticate(self, authorization_code: str) -> OAuthProfile:
        """Exchange one authorization code and return a minimal identity."""


class OAuthAuthenticationError(ValueError):
    """The provider rejected the code or returned an unusable identity."""


class OAuthProviderUnavailable(RuntimeError):
    """A provider request failed for a transient or configuration reason."""


class OAuthProviderConfigurationError(RuntimeError):
    """Required provider configuration is missing."""


class FakeLinkedInProvider:
    """Deterministic provider to inject into tests; never selected by runtime config."""

    def authenticate(self, authorization_code: str) -> OAuthProfile:
        if authorization_code != "fake-linkedin-code":
            raise OAuthAuthenticationError("Invalid authorization code")
        return OAuthProfile(
            provider_subject="fake-linkedin-subject-1",
            email="fake-linkedin-user@example.com",
            full_name="Fake LinkedIn User",
            email_verified=True,
        )


class _HttpOAuthProvider:
    provider_name = ""
    token_url = ""
    userinfo_url = ""

    def __init__(
        self,
        *,
        client_id: str,
        client_secret: str,
        redirect_uri: str,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.client_id = client_id
        self.client_secret = client_secret
        self.redirect_uri = redirect_uri
        self.transport = transport

    def _client(self) -> httpx.Client:
        return httpx.Client(
            timeout=httpx.Timeout(5.0, connect=2.0), transport=self.transport
        )

    def _response_json(self, response: httpx.Response, *, token_exchange: bool = False):
        if response.status_code in {400, 401} and token_exchange:
            raise OAuthAuthenticationError("Invalid authorization code")
        if response.status_code >= 500 or response.status_code >= 400:
            raise OAuthProviderUnavailable("Provider request failed")
        try:
            payload = response.json()
        except ValueError as exc:
            raise OAuthProviderUnavailable("Provider returned invalid data") from exc
        if not isinstance(payload, dict):
            raise OAuthProviderUnavailable("Provider returned invalid data")
        return payload

    def _exchange(self, authorization_code: str) -> str:
        try:
            with self._client() as client:
                response = client.post(
                    self.token_url,
                    data=self._token_fields(authorization_code),
                    headers={"Accept": "application/json"},
                )
            payload = self._response_json(response, token_exchange=True)
        except OAuthAuthenticationError:
            raise
        except (httpx.TimeoutException, httpx.RequestError) as exc:
            raise OAuthProviderUnavailable("Provider request failed") from exc
        access_token = payload.get("access_token")
        if not isinstance(access_token, str) or not access_token:
            raise OAuthAuthenticationError("Provider rejected authorization code")
        return access_token

    def _token_fields(self, authorization_code: str) -> dict[str, str]:
        return {
            "grant_type": "authorization_code",
            "code": authorization_code,
            "client_id": self.client_id,
            "client_secret": self.client_secret,
            "redirect_uri": self.redirect_uri,
        }

    def _get_json(self, url: str, access_token: str) -> dict[str, object]:
        try:
            with self._client() as client:
                response = client.get(
                    url,
                    headers={
                        "Authorization": f"Bearer {access_token}",
                        "Accept": "application/json",
                        **self._headers(),
                    },
                )
            return self._response_json(response)
        except (httpx.TimeoutException, httpx.RequestError) as exc:
            raise OAuthProviderUnavailable("Provider request failed") from exc

    def _headers(self) -> dict[str, str]:
        return {}

    def authenticate(self, authorization_code: str) -> OAuthProfile:
        access_token = self._exchange(authorization_code)
        return self._profile(access_token)

    def _profile(self, access_token: str) -> OAuthProfile:
        raise NotImplementedError


class GoogleOAuthProvider(_HttpOAuthProvider):
    provider_name = "google"
    token_url = "https://oauth2.googleapis.com/token"
    userinfo_url = "https://openidconnect.googleapis.com/v1/userinfo"

    def _profile(self, access_token: str) -> OAuthProfile:
        payload = self._get_json(self.userinfo_url, access_token)
        subject = payload.get("sub")
        email = payload.get("email")
        name = payload.get("name")
        if not isinstance(subject, str) or not isinstance(email, str):
            raise OAuthAuthenticationError("Provider identity is incomplete")
        email_verified = payload.get("email_verified") is True
        email_authoritative = email_verified and (
            email.casefold().endswith("@gmail.com")
            or isinstance(payload.get("hd"), str) and bool(payload["hd"].strip())
        )
        return OAuthProfile(
            provider_subject=subject,
            email=email,
            full_name=name.strip() if isinstance(name, str) and name.strip() else email.split("@", 1)[0],
            email_verified=email_verified,
            email_authoritative=email_authoritative,
        )


class GitHubOAuthProvider(_HttpOAuthProvider):
    provider_name = "github"
    token_url = "https://github.com/login/oauth/access_token"
    userinfo_url = "https://api.github.com/user"

    def _headers(self) -> dict[str, str]:
        return {"X-GitHub-Api-Version": "2022-11-28"}

    def _profile(self, access_token: str) -> OAuthProfile:
        user = self._get_json(self.userinfo_url, access_token)
        subject = user.get("id")
        name = user.get("name") or user.get("login")
        if not isinstance(subject, (str, int)) or not isinstance(name, str):
            raise OAuthAuthenticationError("Provider identity is incomplete")
        emails_url = "https://api.github.com/user/emails"
        try:
            with self._client() as client:
                response = client.get(
                    emails_url,
                    headers={
                        "Authorization": f"Bearer {access_token}",
                        "Accept": "application/vnd.github+json",
                        **self._headers(),
                    },
                )
            payload = response.json()
        except (httpx.TimeoutException, httpx.RequestError, ValueError) as exc:
            raise OAuthProviderUnavailable("Provider request failed") from exc
        if response.status_code >= 400 or not isinstance(payload, list):
            raise OAuthProviderUnavailable("Provider request failed")
        verified_primary = next(
            (
                row.get("email")
                for row in payload
                if isinstance(row, dict)
                and row.get("primary") is True
                and row.get("verified") is True
                and isinstance(row.get("email"), str)
            ),
            None,
        )
        if verified_primary is None:
            raise OAuthAuthenticationError(
                "GitHub did not share a verified email. Make one public or use another sign-in method."
            )
        return OAuthProfile(
            provider_subject=str(subject),
            email=verified_primary,
            full_name=name.strip(),
            email_verified=True,
        )


class LinkedInOAuthProvider(_HttpOAuthProvider):
    provider_name = "linkedin"
    token_url = "https://www.linkedin.com/oauth/v2/accessToken"
    userinfo_url = "https://api.linkedin.com/v2/userinfo"

    def _profile(self, access_token: str) -> OAuthProfile:
        payload = self._get_json(self.userinfo_url, access_token)
        subject = payload.get("sub")
        email = payload.get("email")
        name = payload.get("name")
        if not isinstance(subject, str) or not isinstance(email, str):
            raise OAuthAuthenticationError("Provider identity is incomplete")
        return OAuthProfile(
            provider_subject=subject,
            email=email,
            full_name=name.strip() if isinstance(name, str) and name.strip() else email.split("@", 1)[0],
            email_verified=payload.get("email_verified") is True,
        )


def get_oauth_provider(
    provider: str, settings: Settings | None = None
) -> OAuthProvider:
    settings = settings or get_settings()
    fields = {
        "google": (
            settings.google_oauth_client_id,
            settings.google_oauth_client_secret,
            settings.google_oauth_redirect_uri,
            GoogleOAuthProvider,
        ),
        "github": (
            settings.github_oauth_client_id,
            settings.github_oauth_client_secret,
            settings.github_oauth_redirect_uri,
            GitHubOAuthProvider,
        ),
        "linkedin": (
            settings.linkedin_oauth_client_id,
            settings.linkedin_oauth_client_secret,
            settings.linkedin_oauth_redirect_uri,
            LinkedInOAuthProvider,
        ),
    }
    try:
        client_id, client_secret, redirect_uri, provider_type = fields[provider]
    except KeyError as exc:
        raise ValueError("Unsupported OAuth provider") from exc
    if (
        not client_id
        or client_secret is None
        or not client_secret.get_secret_value().strip()
        or not redirect_uri
    ):
        raise OAuthProviderConfigurationError("OAuth provider is not configured")
    return provider_type(
        client_id=client_id,
        client_secret=client_secret.get_secret_value(),
        redirect_uri=redirect_uri,
    )
