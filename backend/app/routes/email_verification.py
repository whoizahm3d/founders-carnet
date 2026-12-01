"""Non-blocking email verification endpoints with hashed single-use tokens (FR-22, NFR-4)."""

import hashlib
import logging
import secrets
import smtplib
import ssl
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from typing import Annotated
from urllib.parse import urlencode, urlsplit, urlunsplit

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.dependencies import get_current_user
from app.email_verification_schemas import (
    EmailVerificationMessage,
    EmailVerificationWrite,
)
from app.models import EmailVerificationToken, User
from app.rate_limiter import AUTH_LIMIT, limiter

router = APIRouter(prefix="/api/v1/auth", tags=["authentication"])
SessionDep = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]
logger = logging.getLogger(__name__)
INVALID_TOKEN_MESSAGE = "Verification token is invalid or expired."
RESEND_MESSAGE = "Verification email sent."


def issue_and_send_verification(session: Session, user: User) -> None:
    """Create a single-use verification token and send it on a best-effort basis."""
    settings = get_settings()
    now = datetime.now(UTC).replace(tzinfo=None)
    session.execute(
        update(EmailVerificationToken)
        .where(
            EmailVerificationToken.user_id == user.id,
            EmailVerificationToken.used_at.is_(None),
        )
        .values(used_at=now)
    )
    raw_token = secrets.token_urlsafe(32)
    ttl_hours = getattr(settings, "email_verification_ttl_hours", 24)
    session.add(
        EmailVerificationToken(
            user_id=user.id,
            token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
            expires_at=now + timedelta(hours=ttl_hours),
        )
    )
    session.commit()
    try:
        _send_verification_email(user.email, raw_token)
    except Exception as exc:  # noqa: BLE001 — verification email is best-effort.
        logger.warning(
            "email_verification_send_failed error_type=%s", type(exc).__name__
        )


@router.post("/verify-email", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def verify_email(
    payload: EmailVerificationWrite, request: Request, session: SessionDep
) -> None:
    now = datetime.now(UTC).replace(tzinfo=None)
    token_hash = hashlib.sha256(payload.token.encode("utf-8")).hexdigest()
    consumed = session.execute(
        update(EmailVerificationToken)
        .where(
            EmailVerificationToken.token_hash == token_hash,
            EmailVerificationToken.used_at.is_(None),
            EmailVerificationToken.expires_at > now,
        )
        .values(used_at=now)
    )
    if consumed.rowcount != 1:
        session.rollback()
        raise HTTPException(status_code=400, detail=INVALID_TOKEN_MESSAGE)

    user_id = session.scalar(
        select(EmailVerificationToken.user_id).where(
            EmailVerificationToken.token_hash == token_hash,
            EmailVerificationToken.used_at == now,
        )
    )
    user = session.get(User, user_id) if user_id is not None else None
    if user is None or not user.is_active:
        session.commit()
        raise HTTPException(status_code=400, detail=INVALID_TOKEN_MESSAGE)

    if user.email_verified_at is None:
        user.email_verified_at = now
    session.commit()


@router.post(
    "/resend-verification",
    response_model=EmailVerificationMessage | None,
    responses={202: {"model": EmailVerificationMessage}, 204: {"description": "Already verified"}},
)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def resend_verification(
    request: Request,
    current_user: CurrentUser,
    session: SessionDep,
) -> Response:
    if current_user.email_verified_at is not None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    issue_and_send_verification(session, current_user)
    return JSONResponse(
        status_code=status.HTTP_202_ACCEPTED,
        content={"message": RESEND_MESSAGE},
    )


def _send_verification_email(email: str, token: str) -> None:
    settings = get_settings()
    if not all((settings.smtp_host, settings.smtp_from_email, settings.email_verification_url)):
        logger.info("email_verification_skipped_not_configured")
        return

    parsed = urlsplit(settings.email_verification_url)
    query = (
        f"{parsed.query}&{urlencode({'token': token})}"
        if parsed.query
        else urlencode({"token": token})
    )
    link = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, query, parsed.fragment))
    message = EmailMessage()
    message["Subject"] = "Verify your Founders Carnet email"
    message["From"] = settings.smtp_from_email
    message["To"] = email
    message.set_content(
        "Use the link below to verify your email address.\n\n"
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
