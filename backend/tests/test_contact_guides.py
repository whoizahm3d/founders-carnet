import logging
import smtplib

from conftest import TestSessionLocal
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.config import Settings
from app.main import app
from app.models import ContactMessage, User
from app.security import create_access_token, hash_password

client = TestClient(app)


def test_contact_message_is_stored_before_optional_notification(monkeypatch):
    monkeypatch.setattr("app.routes.contact.get_settings", lambda: Settings())
    response = client.post(
        "/api/v1/contact",
        json={"name": " Demo User ", "email": "Demo@Example.com", "message": " Hello team "},
    )
    assert response.status_code == 201
    assert response.json() == {"id": 1, "status": "received"}
    with TestSessionLocal() as session:
        message = session.get(ContactMessage, 1)
        assert message is not None
        assert (message.name, message.email, message.message) == (
            "Demo User", "demo@example.com", "Hello team"
        )


def test_contact_notification_failure_keeps_message_and_logs_no_submission_data(
    monkeypatch, caplog
):
    settings = Settings(
        admin_contact_email="admin@example.com",
        smtp_host="smtp.example.com",
        smtp_from_email="noreply@example.com",
    )
    monkeypatch.setattr("app.routes.contact.get_settings", lambda: settings)

    def fail_notification(**_kwargs):
        raise smtplib.SMTPException("submitted PII must not be logged")

    monkeypatch.setattr("app.routes.contact._send_notification", fail_notification)
    submitted_email = "private-person@example.com"
    submitted_message = "private message text"
    with caplog.at_level(logging.WARNING, logger="app.routes.contact"):
        response = client.post(
            "/api/v1/contact",
            json={"name": "Private Person", "email": submitted_email, "message": submitted_message},
        )
    assert response.status_code == 201
    assert submitted_email not in caplog.text
    assert submitted_message not in caplog.text
    with TestSessionLocal() as session:
        assert session.scalar(select(func.count()).select_from(ContactMessage)) == 1


def test_contact_notification_sends_to_configured_admin(monkeypatch):
    settings = Settings(
        admin_contact_email="admin@example.com",
        smtp_host="smtp.example.com",
        smtp_from_email="noreply@example.com",
    )
    sent = []
    monkeypatch.setattr("app.routes.contact.get_settings", lambda: settings)
    monkeypatch.setattr("app.routes.contact._send_notification", lambda **kwargs: sent.append(kwargs))
    response = client.post(
        "/api/v1/contact",
        json={"name": "Test Person", "email": "test@example.com", "message": "Hello"},
    )
    assert response.status_code == 201
    assert sent == [{
        "name": "Test Person", "email": "test@example.com", "message": "Hello",
        "recipient": "admin@example.com",
    }]


def test_smtp_sender_uses_tls_auth_and_plain_text_message(monkeypatch):
    from app.routes import contact

    sent = []

    class FakeSMTP:
        def __init__(self, host, port, timeout):
            assert (host, port, timeout) == ("smtp.example.com", 587, 10)

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def starttls(self, *, context):
            assert context is not None

        def login(self, username, password):
            assert (username, password) == ("mailer", "mail-secret")

        def send_message(self, message):
            sent.append(message)

    monkeypatch.setattr(
        contact,
        "get_settings",
        lambda: Settings(
            admin_contact_email="admin@example.com",
            smtp_host="smtp.example.com",
            smtp_from_email="noreply@example.com",
            smtp_username="mailer",
            smtp_password="mail-secret",
        ),
    )
    monkeypatch.setattr(contact.smtplib, "SMTP", FakeSMTP)
    contact._send_notification(
        name="Test Person", email="test@example.com", message="Hello", recipient="admin@example.com"
    )
    assert sent[0]["To"] == "admin@example.com"
    assert "Hello" in sent[0].get_content()


def test_contact_rejects_invalid_email_and_blank_message():
    response = client.post(
        "/api/v1/contact",
        json={"name": "Test", "email": "not-an-email", "message": "Hi"},
    )
    assert response.status_code == 422
    response = client.post(
        "/api/v1/contact",
        json={"name": "Test", "email": "test@example.com", "message": "   "},
    )
    assert response.status_code == 422


def test_contact_rate_limit_returns_429(monkeypatch):
    from app.rate_limiter import limiter

    monkeypatch.setattr(limiter, "enabled", True)
    monkeypatch.setattr("app.routes.contact.get_settings", lambda: Settings())
    statuses = [
        client.post(
            "/api/v1/contact",
            json={"name": "Test", "email": "test@example.com", "message": "Hi"},
        ).status_code
        for _ in range(6)
    ]
    assert statuses[:5] == [201] * 5
    assert statuses[5] == 429


def test_guides_require_authentication_and_filter_for_user_role():
    assert client.get("/api/v1/guides").status_code == 401
    for role in ("founder", "talent", "mentor", "investor"):
        email = f"guide-{role}@example.com"
        register = client.post(
            f"/api/v1/auth/register/{role}",
            json={
                "email": email,
                "password": "SecurePass123!",
                "full_name": f"Guide {role.title()}",
                "consent_accepted": True,
            },
        )
        assert register.status_code == 201
        login = client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "SecurePass123!"},
        )
        token = login.json()["access_token"]
        response = client.get(
            "/api/v1/guides", headers={"Authorization": f"Bearer {token}"}
        )
        assert response.status_code == 200
        guides = response.json()["guides"]
        assert [guide["role"] for guide in guides] == ["all", role]
        assert guides[0]["id"] == "all-getting-started"

    with TestSessionLocal() as session:
        admin = User(
            email="guide-admin@example.com",
            full_name="Guide Admin",
            hashed_password=hash_password("SecurePass123!"),
            role="admin",
        )
        session.add(admin)
        session.commit()
        token = create_access_token(subject=str(admin.id), role="admin")
    response = client.get(
        "/api/v1/guides", headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 200
    assert [guide["role"] for guide in response.json()["guides"]] == ["all", "admin"]
