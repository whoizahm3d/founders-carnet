from fastapi.testclient import TestClient
from sqlalchemy import func, select

from conftest import TestSessionLocal
from app.feature_models import (
    ProfileVerification,
    VerificationAppeal,
    VerificationDecision,
)
from app.main import app
from app.models import User

client = TestClient(app)


def _create_user(role: str, slug: str) -> tuple[dict[str, str], int]:
    email = f"{slug}@example.com"
    response = client.post(
        f"/api/v1/auth/register/{role}",
        json={
            "email": email,
            "password": "SecurePass123!",
            "full_name": slug.title(),
            "consent_accepted": True,
        },
    )
    assert response.status_code == 201, response.text
    return _login(email, "SecurePass123!")


def _login(email: str, password: str) -> tuple[dict[str, str], int]:
    response = client.post(
        "/api/v1/auth/login", json={"email": email, "password": password}
    )
    assert response.status_code == 200, response.text
    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
    user_id = client.get("/api/v1/users/me", headers=headers).json()["id"]
    return headers, user_id


def _create_admin() -> dict[str, str]:
    _create_user("mentor", "review-admin")
    with TestSessionLocal() as session:
        user = session.scalar(
            select(User).where(User.email == "review-admin@example.com")
        )
        assert user is not None
        user.role = "admin"
        session.commit()
    return _login("review-admin@example.com", "SecurePass123!")[0]


def _create_pending_appeal(user_id: int) -> int:
    with TestSessionLocal() as session:
        verification = ProfileVerification(
            user_id=user_id,
            portfolio_url="https://example.com/portfolio",
            secp_entity_name="Example Technologies",
            secp_registration_number="TEST-001",
            status="appeal_pending",
            score=0.4,
            band="low",
            signals={"secp_cross_check": "pending"},
            reason="Appeal is waiting for review.",
            threshold_version="test-v1",
            consent_version="test-v1",
            trust_notice_version="test-v1",
        )
        session.add(verification)
        session.flush()
        appeal = VerificationAppeal(
            verification_id=verification.id,
            reason="The profile information was incomplete.",
            added_evidence="The founder has added a registration certificate.",
            status="pending",
        )
        session.add(appeal)
        session.commit()
        return appeal.id


def test_admin_appeals_filter_and_final_decision_are_admin_only():
    founder_headers, founder_id = _create_user("founder", "appeal-owner")
    admin_headers = _create_admin()
    appeal_id = _create_pending_appeal(founder_id)

    missing_auth = client.get("/api/v1/admin/appeals")
    wrong_role = client.get("/api/v1/admin/appeals", headers=founder_headers)
    pending = client.get("/api/v1/admin/appeals", headers=admin_headers)
    approved = client.get(
        "/api/v1/admin/appeals?status=approved", headers=admin_headers
    )

    assert missing_auth.status_code == 401
    assert wrong_role.status_code == 403
    assert pending.status_code == 200, pending.text
    assert [item["appeal_id"] for item in pending.json()] == [appeal_id]
    assert approved.status_code == 200 and approved.json() == []

    decision = client.post(
        f"/api/v1/admin/appeals/{appeal_id}/decision",
        headers=admin_headers,
        json={"decision": "approved", "notes": "Evidence checked."},
    )
    repeated = client.post(
        f"/api/v1/admin/appeals/{appeal_id}/decision",
        headers=admin_headers,
        json={"decision": "rejected", "notes": "Second decision."},
    )

    assert decision.status_code == 200, decision.text
    assert decision.json()["status"] == "approved"
    assert decision.json()["decision_reason"] == "Evidence checked."
    assert repeated.status_code == 409
    with TestSessionLocal() as session:
        verification = session.scalar(
            select(ProfileVerification).where(
                ProfileVerification.user_id == founder_id
            )
        )
        assert verification is not None and verification.status == "verified"
        assert (
            session.scalar(
                select(func.count(VerificationDecision.id)).where(
                    VerificationDecision.reviewer_user_id
                    == client.get("/api/v1/users/me", headers=admin_headers).json()["id"]
                )
            )
            == 1
        )


def test_account_profile_and_password_update_invalidate_existing_token():
    headers, user_id = _create_user("founder", "account-owner")

    renamed = client.patch(
        "/api/v1/users/me", headers=headers, json={"full_name": "  New Name  "}
    )
    blank_name = client.patch(
        "/api/v1/users/me", headers=headers, json={"full_name": "   "}
    )
    bad_password = client.post(
        "/api/v1/users/me/password",
        headers=headers,
        json={"current_password": "WrongSecretValue", "new_password": "BetterPass123!"},
    )
    changed_password = client.post(
        "/api/v1/users/me/password",
        headers=headers,
        json={
            "current_password": "SecurePass123!",
            "new_password": "BetterPass123!",
        },
    )
    old_token = client.get("/api/v1/users/me", headers=headers)
    old_login = client.post(
        "/api/v1/auth/login",
        json={"email": "account-owner@example.com", "password": "SecurePass123!"},
    )
    new_headers, _ = _login("account-owner@example.com", "BetterPass123!")

    assert renamed.status_code == 200 and renamed.json()["full_name"] == "New Name"
    assert blank_name.status_code == 422
    assert bad_password.status_code == 400
    assert "WrongSecretValue" not in bad_password.text
    assert changed_password.status_code == 204
    assert old_token.status_code == 401
    assert old_login.status_code == 401
    assert client.get("/api/v1/users/me", headers=new_headers).status_code == 200
    with TestSessionLocal() as session:
        user = session.get(User, user_id)
        assert user is not None and user.token_version == 1
