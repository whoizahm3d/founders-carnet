"""Provider sign-in endpoints with provider-bound, single-use state (FR-17, NFR-4)."""

import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response, status
from pydantic import EmailStr, TypeAdapter, ValidationError
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import ConsentRecord, OAuthIdentity, OAuthLoginState, User
from app.oauth_schemas import OAuthStateRead
from app.rate_limiter import AUTH_LIMIT, limiter
from app.routes.email_verification import issue_and_send_verification
from app.schemas import AuthSessionResponse, LinkedInSignInRequest, UserRead, UserRole
from app.security import create_access_token, create_restore_token, hash_password
from app.services.oauth import (
    OAuthAuthenticationError,
    OAuthProvider,
    OAuthProviderConfigurationError,
    OAuthProviderUnavailable,
    get_oauth_provider,
)

router = APIRouter(prefix="/api/v1/auth", tags=["authentication"])
SessionDep = Annotated[Session, Depends(get_db)]
STATE_LIFETIME = timedelta(minutes=10)
OAUTH_STATE_HASH_ITERATIONS = 100_000


def oauth_state_digest(raw_state: str) -> str:
    """Store OAuth state using a purpose-bound, expensive digest."""
    secret = get_settings().secret_key.encode("utf-8")
    message = b"founders-carnet:oauth-state:v1:" + raw_state.encode("utf-8")
    return hashlib.pbkdf2_hmac(
        "sha256", message, secret, OAUTH_STATE_HASH_ITERATIONS
    ).hex()


def _provider(provider_name: str) -> OAuthProvider:
    try:
        return get_oauth_provider(provider_name)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Unsupported OAuth provider") from exc
    except OAuthProviderConfigurationError as exc:
        raise HTTPException(
            status_code=503, detail="OAuth provider is not configured"
        ) from exc


@router.get("/{provider}/state", response_model=OAuthStateRead)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def create_oauth_state(
    provider: str, request: Request, session: SessionDep
) -> OAuthStateRead:
    _provider(provider)
    now = datetime.now(UTC).replace(tzinfo=None)
    raw_state = secrets.token_urlsafe(32)
    expires_at = now + STATE_LIFETIME
    session.add(
        OAuthLoginState(
            provider=provider,
            state_hash=oauth_state_digest(raw_state),
            expires_at=expires_at,
        )
    )
    session.commit()
    return OAuthStateRead(state=raw_state, expires_at=expires_at)


@router.post(
    "/google/{role}", response_model=AuthSessionResponse, status_code=status.HTTP_201_CREATED
)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def google_sign_in(
    role: UserRole,
    payload: LinkedInSignInRequest,
    request: Request,
    response: Response,
    session: SessionDep,
    oauth_state: Annotated[str, Header(alias="X-OAuth-State")],
) -> AuthSessionResponse:
    return _sign_in("google", role, payload, oauth_state, response, session)


@router.post(
    "/github/{role}", response_model=AuthSessionResponse, status_code=status.HTTP_201_CREATED
)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def github_sign_in(
    role: UserRole,
    payload: LinkedInSignInRequest,
    request: Request,
    response: Response,
    session: SessionDep,
    oauth_state: Annotated[str, Header(alias="X-OAuth-State")],
) -> AuthSessionResponse:
    return _sign_in("github", role, payload, oauth_state, response, session)


@router.post(
    "/linkedin/{role}", response_model=AuthSessionResponse, status_code=status.HTTP_201_CREATED
)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def linkedin_sign_in(
    role: UserRole,
    payload: LinkedInSignInRequest,
    request: Request,
    response: Response,
    session: SessionDep,
    oauth_state: Annotated[str, Header(alias="X-OAuth-State")],
) -> AuthSessionResponse:
    return _sign_in("linkedin", role, payload, oauth_state, response, session)


def _sign_in(
    provider_name: str,
    role: str,
    payload: LinkedInSignInRequest,
    oauth_state: str,
    response: Response,
    session: Session,
) -> AuthSessionResponse:
    if not payload.consent_accepted:
        raise HTTPException(status_code=400, detail="Consent is required before registration")
    provider = _provider(provider_name)
    state_hash = oauth_state_digest(oauth_state)
    now = datetime.now(UTC).replace(tzinfo=None)
    consumed = session.execute(
        update(OAuthLoginState)
        .where(
            OAuthLoginState.provider == provider_name,
            OAuthLoginState.state_hash == state_hash,
            OAuthLoginState.used_at.is_(None),
            OAuthLoginState.expires_at > now,
        )
        .values(used_at=now)
    )
    if consumed.rowcount != 1:
        session.rollback()
        raise HTTPException(status_code=400, detail="OAuth state is invalid or expired")
    session.commit()

    try:
        identity_data = provider.authenticate(payload.authorization_code)
    except OAuthAuthenticationError as exc:
        detail = str(exc) if "GitHub did not share a verified email" in str(exc) else "OAuth authentication failed"
        raise HTTPException(status_code=401, detail=detail) from exc
    except OAuthProviderUnavailable as exc:
        raise HTTPException(status_code=503, detail="OAuth provider is temporarily unavailable") from exc
    if not identity_data.email_verified:
        raise HTTPException(status_code=401, detail="Provider email is not verified")
    try:
        normalized_email = str(TypeAdapter(EmailStr).validate_python(identity_data.email)).casefold()
    except ValidationError as exc:
        raise HTTPException(status_code=401, detail="Provider identity is incomplete") from exc
    full_name = identity_data.full_name.strip()
    if (
        not identity_data.provider_subject
        or len(identity_data.provider_subject) > 255
        or not full_name
        or len(full_name) > 255
    ):
        raise HTTPException(status_code=401, detail="Provider identity is incomplete")

    identity = session.scalar(
        select(OAuthIdentity).where(
            OAuthIdentity.provider == provider_name,
            OAuthIdentity.provider_subject == identity_data.provider_subject,
        )
    )
    if identity is not None:
        user = identity.user
        if user.deleted_at is not None:
            grace_days = get_settings().account_deletion_grace_days
            scheduled_for = user.deletion_scheduled_for or (
                user.deleted_at + timedelta(days=grace_days)
            )
            if datetime.now(UTC).replace(tzinfo=None) >= scheduled_for:
                raise HTTPException(
                    status_code=403,
                    detail="Account deletion grace period has expired",
                )
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "account_pending_deletion",
                    "message": "This account is scheduled for permanent deletion.",
                    "deletion_scheduled_for": scheduled_for.isoformat(),
                    "restore_token": create_restore_token(
                        subject=str(user.id), token_version=user.token_version
                    ),
                },
            )
        if not user.is_active:
            raise HTTPException(status_code=409, detail="OAuth identity cannot be used for this role")
        if user.role != role:
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "account_exists",
                    "role": user.role,
                    "message": "OAuth email belongs to another role",
                },
            )
        if user.email_verified_at is None:
            issue_and_send_verification(session, user)
        response.status_code = status.HTTP_200_OK
        return _session_response(user)

    existing = session.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        if provider_name == "google" and not identity_data.email_authoritative:
            raise HTTPException(
                status_code=409,
                detail="Google email is not authoritative for account linking",
            )
        if existing.deleted_at is not None:
            grace_days = get_settings().account_deletion_grace_days
            scheduled_for = existing.deletion_scheduled_for or (
                existing.deleted_at + timedelta(days=grace_days)
            )
            if datetime.now(UTC).replace(tzinfo=None) >= scheduled_for:
                raise HTTPException(
                    status_code=403,
                    detail="Account deletion grace period has expired",
                )
            raise HTTPException(
                status_code=403,
                detail={
                    "code": "account_pending_deletion",
                    "message": "This account is scheduled for permanent deletion.",
                    "deletion_scheduled_for": scheduled_for.isoformat(),
                    "restore_token": create_restore_token(
                        subject=str(existing.id), token_version=existing.token_version
                    ),
                },
            )
        if not existing.is_active:
            raise HTTPException(status_code=409, detail="OAuth identity cannot be linked")
        if existing.role != role or existing.role == "admin":
            raise HTTPException(
                status_code=409,
                detail={
                    "code": "account_exists",
                    "role": existing.role,
                    "message": "OAuth email belongs to another role",
                },
            )
        if session.scalar(
            select(OAuthIdentity.id).where(
                OAuthIdentity.user_id == existing.id,
                OAuthIdentity.provider == provider_name,
            )
        ) is not None:
            raise HTTPException(status_code=409, detail="OAuth provider is linked to another identity")
        user = existing
    else:
        user = User(
            email=normalized_email,
            full_name=full_name,
            hashed_password=hash_password(secrets.token_urlsafe(32)),
            role=role,
            is_active=True,
            email_verified_at=None,
        )
        session.add(user)
        session.flush()
        session.add(
            ConsentRecord(
                user_id=user.id,
                consent_type="non_essential_processing",
                consent_version="registration-v1",
                source=f"{provider_name}_registration",
            )
        )

    session.add(
        OAuthIdentity(
            user_id=user.id,
            provider=provider_name,
            provider_subject=identity_data.provider_subject,
        )
    )
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        raise HTTPException(status_code=409, detail="OAuth identity is already linked") from exc
    session.refresh(user)
    if user.email_verified_at is None:
        issue_and_send_verification(session, user)
    response.status_code = status.HTTP_201_CREATED if existing is None else status.HTTP_200_OK
    return _session_response(user)


def _session_response(user: User) -> AuthSessionResponse:
    return AuthSessionResponse(
        access_token=create_access_token(
            subject=str(user.id), role=user.role, token_version=user.token_version
        ),
        user=UserRead.model_validate(user),
    )
