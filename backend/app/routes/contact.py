"""Public contact intake with durable storage before optional email delivery."""

import logging
import smtplib
import ssl
from email.message import EmailMessage
from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.contact_schemas import ContactMessageRead, ContactMessageWrite
from app.database import get_db
from app.models import ContactMessage
from app.rate_limiter import limiter

router = APIRouter(prefix="/api/v1/contact", tags=["contact"])
SessionDep = Annotated[Session, Depends(get_db)]
logger = logging.getLogger(__name__)


@router.post("", response_model=ContactMessageRead, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/hour")
def create_contact_message(
    payload: ContactMessageWrite,
    request: Request,
    response: Response,
    session: SessionDep,
) -> ContactMessageRead:
    message = ContactMessage(
        name=payload.name,
        email=str(payload.email),
        message=payload.message,
    )
    session.add(message)
    session.commit()
    session.refresh(message)

    settings = get_settings()
    recipient = settings.contact_recipient_email.strip() or (
        str(settings.admin_contact_email) if settings.admin_contact_email else ""
    )
    if recipient:
        try:
            _send_notification(
                name=payload.name,
                email=str(payload.email),
                message=payload.message,
                recipient=recipient,
            )
        except Exception as exc:  # noqa: BLE001 — keep saved messages if notification fails.
            logger.warning(
                "contact_notification_failed error_type=%s", type(exc).__name__
            )

    return ContactMessageRead(id=message.id)


def _send_notification(*, name: str, email: str, message: str, recipient: str) -> None:
    settings = get_settings()
    mail = EmailMessage()
    mail["Subject"] = "Founders Carnet contact form submission"
    mail["From"] = settings.smtp_from_email
    mail["To"] = recipient
    mail.set_content(f"Name: {name}\nEmail: {email}\n\n{message}")

    with smtplib.SMTP(
        settings.smtp_host,
        settings.smtp_port,
        timeout=settings.smtp_timeout_seconds,
    ) as client:
        if settings.smtp_starttls:
            client.starttls(context=ssl.create_default_context())
        if settings.smtp_username and settings.smtp_password:
            client.login(settings.smtp_username, settings.smtp_password.get_secret_value())
        client.send_message(mail)
