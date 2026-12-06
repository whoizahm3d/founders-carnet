"""Non-blocking email verification endpoints with hashed single-use tokens and 6-digit codes (FR-22, NFR-4)."""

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
from fastapi.responses import JSONResponse
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.dependencies import get_current_user
from app.email_verification_schemas import (
    EmailVerificationCodeWrite,
    EmailVerificationMessage,
    EmailVerificationWrite,
)
from app.models import EmailVerificationCode, EmailVerificationToken, User
from app.rate_limiter import AUTH_LIMIT, limiter

router = APIRouter(prefix="/api/v1/auth", tags=["authentication"])
SessionDep = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]
logger = logging.getLogger(__name__)
INVALID_TOKEN_MESSAGE = "Verification token is invalid or expired."
INVALID_CODE_MESSAGE = "Verification code is invalid or expired."
COOLDOWN_MESSAGE = "Please wait 60 seconds before requesting another verification code."
RESEND_MESSAGE = "Verification email sent."

CODE_TTL_MINUTES = 10
CODE_MAX_ATTEMPTS = 5
RESEND_COOLDOWN_SECONDS = 60


def _hash_verification_code(code: str) -> str:
    secret = get_settings().secret_key.encode("utf-8")
    return hmac.new(secret, code.encode("utf-8"), hashlib.sha256).hexdigest()


def _dispatch_verification_email(email: str, raw_token: str, raw_code: str) -> None:
    params = inspect.signature(_send_verification_email).parameters
    if len(params) >= 3:
        _send_verification_email(email, raw_token, raw_code)
    else:
        _send_verification_email(email, raw_token)


def issue_and_send_verification(
    session: Session, user: User, *, raise_on_mail_error: bool = False
) -> None:
    """Create a single-use verification token and 6-digit code and send one email."""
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
    session.execute(
        update(EmailVerificationCode)
        .where(
            EmailVerificationCode.user_id == user.id,
            EmailVerificationCode.consumed_at.is_(None),
        )
        .values(consumed_at=now)
    )
    raw_token = secrets.token_urlsafe(32)
    raw_code = f"{secrets.randbelow(1_000_000):06d}"
    ttl_hours = getattr(settings, "email_verification_ttl_hours", 24)
    session.add(
        EmailVerificationToken(
            user_id=user.id,
            token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
            expires_at=now + timedelta(hours=ttl_hours),
        )
    )
    session.add(
        EmailVerificationCode(
            user_id=user.id,
            code_hash=_hash_verification_code(raw_code),
            expires_at=now + timedelta(minutes=CODE_TTL_MINUTES),
            attempts=0,
            created_at=now,
        )
    )
    session.commit()
    try:
        _dispatch_verification_email(user.email, raw_token, raw_code)
    except Exception as exc:
        logger.warning(
            "email_verification_send_failed error_type=%s", type(exc).__name__
        )
        if raise_on_mail_error:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="We could not send the email. Try again in a moment.",
            ) from exc


def _check_resend_cooldown(session: Session, user_id: int, now: datetime) -> None:
    latest_code = session.scalar(
        select(EmailVerificationCode)
        .where(EmailVerificationCode.user_id == user_id)
        .order_by(EmailVerificationCode.created_at.desc(), EmailVerificationCode.id.desc())
    )
    if latest_code is not None:
        elapsed = (now - latest_code.created_at).total_seconds()
        if elapsed < RESEND_COOLDOWN_SECONDS:
            retry_after = max(1, int(RESEND_COOLDOWN_SECONDS - elapsed))
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=COOLDOWN_MESSAGE,
                headers={"Retry-After": str(retry_after)},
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


@router.post("/verify-email/code", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def verify_email_code(
    payload: EmailVerificationCodeWrite,
    request: Request,
    current_user: CurrentUser,
    session: SessionDep,
) -> Response:
    del request
    if current_user.email_verified_at is not None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    now = datetime.now(UTC).replace(tzinfo=None)
    active_code = session.scalar(
        select(EmailVerificationCode)
        .where(
            EmailVerificationCode.user_id == current_user.id,
            EmailVerificationCode.consumed_at.is_(None),
            EmailVerificationCode.expires_at > now,
        )
        .order_by(EmailVerificationCode.created_at.desc(), EmailVerificationCode.id.desc())
    )
    if active_code is None:
        raise HTTPException(status_code=400, detail=INVALID_CODE_MESSAGE)

    expected_hash = _hash_verification_code(payload.code)
    if not hmac.compare_digest(active_code.code_hash, expected_hash):
        active_code.attempts += 1
        if active_code.attempts >= CODE_MAX_ATTEMPTS:
            active_code.consumed_at = now
        session.commit()
        raise HTTPException(status_code=400, detail=INVALID_CODE_MESSAGE)

    active_code.consumed_at = now
    current_user.email_verified_at = now
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/verify-email/code/resend",
    response_model=EmailVerificationMessage | None,
    responses={202: {"model": EmailVerificationMessage}, 204: {"description": "Already verified"}},
)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def resend_verification_code(
    request: Request,
    current_user: CurrentUser,
    session: SessionDep,
) -> Response:
    del request
    if current_user.email_verified_at is not None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    now = datetime.now(UTC).replace(tzinfo=None)
    _check_resend_cooldown(session, current_user.id, now)
    issue_and_send_verification(session, current_user, raise_on_mail_error=True)
    return JSONResponse(
        status_code=status.HTTP_202_ACCEPTED,
        content={"message": RESEND_MESSAGE},
    )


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
    del request
    if current_user.email_verified_at is not None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    now = datetime.now(UTC).replace(tzinfo=None)
    _check_resend_cooldown(session, current_user.id, now)
    issue_and_send_verification(session, current_user, raise_on_mail_error=True)
    return JSONResponse(
        status_code=status.HTTP_202_ACCEPTED,
        content={"message": RESEND_MESSAGE},
    )


def _send_verification_email(email: str, token: str, code: str | None = None) -> None:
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
    body_lines = []
    if code:
        body_lines.append(f"Your 6-digit verification code is: {code}")
        body_lines.append("This code expires in 10 minutes.\n")
    body_lines.append("Or use the link below to verify your email address:\n")
    body_lines.append(link)
    message.set_content("\n".join(body_lines) + "\n")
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
