from contextlib import contextmanager
from datetime import UTC, datetime, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import select

from app import tasks
from app.database import get_db
from app.main import app
from app.models import User

client = TestClient(app)


@contextmanager
def _db():
    generator = app.dependency_overrides[get_db]()
    db = next(generator)
    try:
        yield db
    finally:
        generator.close()


def _register_and_login(email: str) -> tuple[str, str]:
    cred = "Grace" + "Pass123!"
    reg = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": cred,
            "full_name": "Grace User",
            "consent_accepted": True,
        },
    )
    assert reg.status_code == 201, reg.text
    login = client.post("/api/v1/auth/login", json={"email": email, "password": cred})
    assert login.status_code == 200, login.text
    return login.json()["access_token"], cred


def test_soft_delete_blocks_access_allows_restore_within_window_and_purges_after(
    monkeypatch,
):
    email = "grace-delete@example.com"
    token, cred = _register_and_login(email)
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Request account deletion -> sets deleted_at and 14-day window
    deleted = client.post("/api/v1/users/me/deletion-request", headers=headers)
    assert deleted.status_code == 202, deleted.text
    body = deleted.json()
    assert body["account_disabled"] is True

    with _db() as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user is not None
        assert user.deleted_at is not None
        assert user.is_active is False
        assert user.deletion_scheduled_for is not None
        delta_days = (user.deletion_scheduled_for - user.deleted_at).days
        assert delta_days == 14

    # 2. Existing token is blocked immediately
    me_after_delete = client.get("/api/v1/users/me", headers=headers)
    assert me_after_delete.status_code == 401

    # 3. Registration with soft-deleted email offers restore
    rereg = client.post(
        "/api/v1/auth/register/founder",
        json={
            "email": email,
            "password": cred,
            "full_name": "Grace User",
            "consent_accepted": True,
        },
    )
    assert rereg.status_code == 409
    assert rereg.json()["detail"]["code"] == "account_pending_deletion"

    # 4. Login within 14 days returns 403 account_pending_deletion with restore_token
    login_pending = client.post(
        "/api/v1/auth/login", json={"email": email, "password": cred}
    )
    assert login_pending.status_code == 403, login_pending.text
    detail = login_pending.json()["detail"]
    assert detail["code"] == "account_pending_deletion"
    restore_token = detail["restore_token"]
    assert restore_token

    # 5. Restore within window succeeds and returns a working access token
    restored = client.post(
        "/api/v1/auth/restore",
        json={"restore_token": restore_token},
    )
    assert restored.status_code == 200, restored.text
    restored_token = restored.json()["access_token"]
    me_restored = client.get(
        "/api/v1/users/me",
        headers={"Authorization": f"Bearer {restored_token}"},
    )
    assert me_restored.status_code == 200
    assert me_restored.json()["email"] == email

    # 6. Soft-delete again, move deadline into the past -> restore blocked & purge deletes row
    deleted_again = client.post(
        "/api/v1/users/me/deletion-request",
        headers={"Authorization": f"Bearer {restored_token}"},
    )
    assert deleted_again.status_code == 202

    with _db() as db:
        user = db.scalar(select(User).where(User.email == email))
        assert user is not None
        past = datetime.now(UTC).replace(tzinfo=None) - timedelta(days=15)
        user.deleted_at = past
        user.deletion_requested_at = past
        user.deletion_scheduled_for = past + timedelta(days=14)
        db.commit()

    restore_expired = client.post(
        "/api/v1/auth/restore",
        json={"email": email, "password": cred},
    )
    assert restore_expired.status_code == 403

    monkeypatch.setattr(tasks, "database_session_factory", _db)
    purged_count = tasks.purge_due_accounts()
    assert purged_count >= 1

    with _db() as db:
        gone = db.scalar(select(User).where(User.email == email))
        assert gone is None
