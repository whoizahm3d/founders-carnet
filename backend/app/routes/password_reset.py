"""Generic-response password reset endpoints with hashed single-use tokens (NFR-4)."""

import hashlib
import logging
import secrets
import smtplib
import ssl
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from typing import Annotated
from urllib.parse import urlencode, urlsplit, urlunsplit

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import PasswordResetToken, User
from app.password_reset_schemas import (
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
GENERIC_MESSAGE = "If an account exists, reset instructions will be sent."
INVALID_TOKEN_MESSAGE = "Reset token is invalid or expired."


@router.post(
    "/forgot-password",
    response_model=PasswordResetMessage,
    status_code=status.HTTP_202_ACCEPTED,
)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def request_password_reset(
    payload: PasswordResetRequest, request: Request, session: SessionDep
) -> PasswordResetMessage:
    settings = get_settings()
    if not all((settings.smtp_host, settings.smtp_from_email, settings.password_reset_url)):
        raise HTTPException(
            status_code=503, detail="Password reset email is not configured"
        )

    email = str(payload.email).strip().casefold()
    user = session.scalar(select(User).where(User.email == email, User.is_active.is_(True)))
    if user is not None:
        now = datetime.now(UTC).replace(tzinfo=None)
        session.execute(
            update(PasswordResetToken)
            .where(
                PasswordResetToken.user_id == user.id,
                PasswordResetToken.used_at.is_(None),
            )
            .values(used_at=now)
        )
        raw_token = secrets.token_urlsafe(32)
        session.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
                expires_at=now + RESET_LIFETIME,
            )
        )
        session.commit()
        try:
            _send_reset_email(email, raw_token)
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


def _send_reset_email(email: str, token: str) -> None:
    settings = get_settings()
    reset_url = settings.password_reset_url
    parsed = urlsplit(reset_url)
    query = f"{parsed.query}&{urlencode({'token': token})}" if parsed.query else urlencode({"token": token})
    link = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, query, parsed.fragment))
    message = EmailMessage()
    message["Subject"] = "Reset your Founders Carnet password"
    message["From"] = settings.smtp_from_email
    message["To"] = email
    message.set_content(
        "Use the one-time link below to set a new password. It expires in 30 minutes.\n\n"
        f"{link}\n"
    )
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
