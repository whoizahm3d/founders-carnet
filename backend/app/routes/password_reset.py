"""Generic-response password reset endpoints with hashed tokens and 6-digit codes (NFR-4)."""

import hashlib
import hmac
import inspect
import logging
import secrets
import smtplib
import ssl
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from typing import Annotated
from urllib.parse import urlencode, urlsplit, urlunsplit

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import (
    ConsentRecord,
    OAuthIdentity,
    PasswordResetCode,
    PasswordResetToken,
    User,
)
from app.password_reset_schemas import (
    PasswordResetCodeWrite,
    PasswordResetMessage,
    PasswordResetRequest,
    PasswordResetWrite,
)
from app.rate_limiter import AUTH_LIMIT, limiter
from app.security import hash_password

router = APIRouter(prefix="/api/v1/auth", tags=["authentication"])
SessionDep = Annotated[Session, Depends(get_db)]
logger = logging.getLogger(__name__)
RESET_LIFETIME = timedelta(minutes=30)
RESET_CODE_TTL_MINUTES = 10
RESET_CODE_MAX_ATTEMPTS = 5
RESET_RESEND_COOLDOWN_SECONDS = 60
GENERIC_MESSAGE = "If an account exists, reset instructions will be sent."
INVALID_TOKEN_MESSAGE = "Reset token is invalid or expired."
INVALID_CODE_MESSAGE = "Reset code is invalid or expired."


def _hash_reset_code(code: str) -> str:
    secret = get_settings().secret_key.encode("utf-8")
    return hmac.new(secret, code.encode("utf-8"), hashlib.sha256).hexdigest()


def _dispatch_reset_email(email: str, raw_token: str, raw_code: str) -> None:
    params = inspect.signature(_send_reset_email).parameters
    if len(params) >= 3:
        _send_reset_email(email, raw_token, raw_code)
    else:
        _send_reset_email(email, raw_token)


def _oauth_only_provider_label(session: Session, user_id: int) -> str | None:
    oauth_row = session.scalar(
        select(OAuthIdentity).where(OAuthIdentity.user_id == user_id)
    )
    if oauth_row is None:
        return None
    has_password_consent = session.scalar(
        select(ConsentRecord.id).where(
            ConsentRecord.user_id == user_id,
            ConsentRecord.source == "password_registration",
        )
    )
    if has_password_consent is not None:
        return None
    labels = {"google": "Google", "github": "GitHub", "linkedin": "LinkedIn"}
    return labels.get(oauth_row.provider, oauth_row.provider.title())


@router.post(
    "/forgot-password",
    response_model=PasswordResetMessage,
    status_code=status.HTTP_202_ACCEPTED,
)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def request_password_reset(
    payload: PasswordResetRequest, request: Request, session: SessionDep
) -> PasswordResetMessage:
    del request
    settings = get_settings()
    if not all((settings.smtp_host, settings.smtp_from_email, settings.password_reset_url)):
        raise HTTPException(
            status_code=503, detail="Password reset email is not configured"
        )

    email = str(payload.email).strip().casefold()
    user = session.scalar(select(User).where(User.email == email, User.is_active.is_(True)))
    if user is not None:
        now = datetime.now(UTC).replace(tzinfo=None)
        oauth_provider = _oauth_only_provider_label(session, user.id)
        if oauth_provider is not None:
            try:
                _send_oauth_notice_email(email, oauth_provider)
            except Exception as exc:  # noqa: BLE001 — preserve generic 202 response.
                logger.warning(
                    "password_reset_email_failed error_type=%s", type(exc).__name__
                )
            return PasswordResetMessage(message=GENERIC_MESSAGE)

        latest_code = session.scalar(
            select(PasswordResetCode)
            .where(PasswordResetCode.user_id == user.id)
            .order_by(PasswordResetCode.created_at.desc(), PasswordResetCode.id.desc())
        )
        if latest_code is not None:
            elapsed = (now - latest_code.created_at).total_seconds()
            if elapsed < RESET_RESEND_COOLDOWN_SECONDS:
                return PasswordResetMessage(message=GENERIC_MESSAGE)

        session.execute(
            update(PasswordResetToken)
            .where(
                PasswordResetToken.user_id == user.id,
                PasswordResetToken.used_at.is_(None),
            )
            .values(used_at=now)
        )
        session.execute(
            update(PasswordResetCode)
            .where(
                PasswordResetCode.user_id == user.id,
                PasswordResetCode.consumed_at.is_(None),
            )
            .values(consumed_at=now)
        )
        raw_token = secrets.token_urlsafe(32)
        raw_code = f"{secrets.randbelow(1_000_000):06d}"
        session.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
                expires_at=now + RESET_LIFETIME,
            )
        )
        session.add(
            PasswordResetCode(
                user_id=user.id,
                code_hash=_hash_reset_code(raw_code),
                expires_at=now + timedelta(minutes=RESET_CODE_TTL_MINUTES),
                attempts=0,
                created_at=now,
            )
        )
        session.commit()
        try:
            _dispatch_reset_email(email, raw_token, raw_code)
        except Exception as exc:  # noqa: BLE001 — preserve the generic response if email fails.
            logger.warning(
                "password_reset_email_failed error_type=%s", type(exc).__name__
            )
    return PasswordResetMessage(message=GENERIC_MESSAGE)


@router.post("/reset-password", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def reset_password(
    payload: PasswordResetWrite, request: Request, session: SessionDep
) -> None:
    del request
    now = datetime.now(UTC).replace(tzinfo=None)
    token_hash = hashlib.sha256(payload.token.encode("utf-8")).hexdigest()
    consumed = session.execute(
        update(PasswordResetToken)
        .where(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at.is_(None),
            PasswordResetToken.expires_at > now,
        )
        .values(used_at=now)
    )
    if consumed.rowcount != 1:
        session.rollback()
        raise HTTPException(status_code=400, detail=INVALID_TOKEN_MESSAGE)

    user_id = session.scalar(
        select(PasswordResetToken.user_id).where(
            PasswordResetToken.token_hash == token_hash,
            PasswordResetToken.used_at == now,
        )
    )
    user = session.get(User, user_id) if user_id is not None else None
    if user is None or not user.is_active:
        session.commit()
        raise HTTPException(status_code=400, detail=INVALID_TOKEN_MESSAGE)
    user.hashed_password = hash_password(payload.new_password)
    user.token_version += 1
    session.commit()


@router.post("/reset-password/code", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def reset_password_by_code(
    payload: PasswordResetCodeWrite, request: Request, session: SessionDep
) -> Response:
    del request
    email = str(payload.email).strip().casefold()
    user = session.scalar(select(User).where(User.email == email, User.is_active.is_(True)))
    if user is None:
        raise HTTPException(status_code=400, detail=INVALID_CODE_MESSAGE)

    now = datetime.now(UTC).replace(tzinfo=None)
    active_code = session.scalar(
        select(PasswordResetCode)
        .where(
            PasswordResetCode.user_id == user.id,
            PasswordResetCode.consumed_at.is_(None),
            PasswordResetCode.expires_at > now,
        )
        .order_by(PasswordResetCode.created_at.desc(), PasswordResetCode.id.desc())
    )
    if active_code is None:
        raise HTTPException(status_code=400, detail=INVALID_CODE_MESSAGE)

    expected_hash = _hash_reset_code(payload.code)
    if not hmac.compare_digest(active_code.code_hash, expected_hash):
        active_code.attempts += 1
        if active_code.attempts >= RESET_CODE_MAX_ATTEMPTS:
            active_code.consumed_at = now
        session.commit()
        raise HTTPException(status_code=400, detail=INVALID_CODE_MESSAGE)

    active_code.consumed_at = now
    user.hashed_password = hash_password(payload.new_password)
    user.token_version += 1
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _send_smtp_message(message: EmailMessage) -> None:
    settings = get_settings()
    with smtplib.SMTP(
        settings.smtp_host,
        settings.smtp_port,
        timeout=settings.smtp_timeout_seconds,
    ) as client:
        if settings.smtp_starttls:
            client.starttls(context=ssl.create_default_context())
        if settings.smtp_username and settings.smtp_password:
            client.login(settings.smtp_username, settings.smtp_password.get_secret_value())
        client.send_message(message)


def _send_oauth_notice_email(email: str, provider_label: str) -> None:
    settings = get_settings()
    message = EmailMessage()
    message["Subject"] = "Sign in to Founders Carnet"
    message["From"] = settings.smtp_from_email
    message["To"] = email
    message.set_content(
        f"This account uses {provider_label} sign-in. Use that button on the sign-in page; no password is needed.\n"
    )
    _send_smtp_message(message)


def _send_reset_email(email: str, token: str, code: str | None = None) -> None:
    settings = get_settings()
    reset_url = settings.password_reset_url
    parsed = urlsplit(reset_url)
    query = f"{parsed.query}&{urlencode({'token': token})}" if parsed.query else urlencode({"token": token})
    link = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, query, parsed.fragment))
    message = EmailMessage()
    message["Subject"] = "Reset your Founders Carnet password"
    message["From"] = settings.smtp_from_email
    message["To"] = email
    if code:
        message.set_content(
            f"Your 6-digit password reset code is: {code}\n"
            "This code expires in 10 minutes.\n\n"
            "You can also use the one-time link below:\n"
            f"{link}\n"
        )
    else:
        message.set_content(
            "Use the one-time link below to set a new password. It expires in 30 minutes.\n\n"
            f"{link}\n"
        )
    _send_smtp_message(message)
