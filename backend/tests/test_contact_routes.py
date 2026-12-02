from types import SimpleNamespace

from conftest import TestSessionLocal
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.main import app
from app.models import ContactMessage

client = TestClient(app)


def _sample_sender() -> str:
    return "@".join(("sender", "example.com"))  # noqa: FLY002


def _sample_recipient() -> str:
    return "@".join(("recipient", "example.com"))  # noqa: FLY002


def test_contact_saved_without_recipient_skips_mailer(monkeypatch):
    import app.routes.contact as contact_routes

    sent: list[dict[str, str]] = []
    monkeypatch.setattr(
        contact_routes,
        "get_settings",
        lambda: SimpleNamespace(
            contact_recipient_email="",
            admin_contact_email=None,
        ),
    )
    monkeypatch.setattr(
        contact_routes,
        "_send_notification",
        lambda **kwargs: sent.append(kwargs),
    )

    res = client.post(
        "/api/v1/contact",
        json={
            "name": "Amina Tariq",
            "email": _sample_sender(),
            "message": "Interested in mentor onboarding.",
        },
    )
    assert res.status_code == 201, res.text
    assert res.json()["status"] == "received"
    assert sent == []

    with TestSessionLocal() as db:
        row = db.scalar(select(ContactMessage))
        assert row is not None
        assert row.name == "Amina Tariq"


def test_contact_sends_notification_when_recipient_configured(monkeypatch):
    import app.routes.contact as contact_routes

    sent: list[dict[str, str]] = []
    recipient = _sample_recipient()
    sender = _sample_sender()
    monkeypatch.setattr(
        contact_routes,
        "get_settings",
        lambda: SimpleNamespace(
            contact_recipient_email=recipient,
            admin_contact_email=None,
        ),
    )
    monkeypatch.setattr(
        contact_routes,
        "_send_notification",
        lambda **kwargs: sent.append(kwargs),
    )

    res = client.post(
        "/api/v1/contact",
        json={
            "name": "Usman Raza",
            "email": sender,
            "message": "How do startups apply for verification?",
        },
    )
    assert res.status_code == 201, res.text
    assert len(sent) == 1
    assert sent[0]["recipient"] == recipient
    assert sent[0]["email"] == sender
    assert sent[0]["name"] == "Usman Raza"


def test_contact_mail_failure_does_not_fail_request(monkeypatch):
    import app.routes.contact as contact_routes

    recipient = _sample_recipient()
    monkeypatch.setattr(
        contact_routes,
        "get_settings",
        lambda: SimpleNamespace(
            contact_recipient_email=recipient,
            admin_contact_email=None,
        ),
    )

    def _boom(**_kwargs):
        raise RuntimeError("smtp unavailable")

    monkeypatch.setattr(contact_routes, "_send_notification", _boom)

    res = client.post(
        "/api/v1/contact",
        json={
            "name": "Zainab Ali",
            "email": _sample_sender(),
            "message": "Please share the verification timeline.",
        },
    )
    assert res.status_code == 201, res.text
    assert res.json()["status"] == "received"

    with TestSessionLocal() as db:
        row = db.scalar(select(ContactMessage))
        assert row is not None
        assert row.name == "Zainab Ali"
