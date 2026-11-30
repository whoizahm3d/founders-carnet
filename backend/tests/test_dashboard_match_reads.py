from conftest import TestSessionLocal
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.feature_models import (
    EcosystemProfile,
    JobListing,
    MatchRecord,
    ProfileVerification,
    ReadinessAssessment,
)
from app.main import app
from app.models import FounderProfile, Startup, User

client = TestClient(app)


def _create_user(role: str, slug: str) -> tuple[dict[str, str], int]:
    email = f"{slug}@example.com"
    created = client.post(
        f"/api/v1/auth/register/{role}",
        json={
            "email": email,
            "password": "SecurePass123!",
            "full_name": slug.replace("-", " ").title(),
            "consent_accepted": True,
        },
    )
    assert created.status_code == 201, created.text
    logged_in = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "SecurePass123!"},
    )
    assert logged_in.status_code == 200, logged_in.text
    headers = {"Authorization": f"Bearer {logged_in.json()['access_token']}"}
    user_id = client.get("/api/v1/users/me", headers=headers).json()["id"]
    return headers, user_id


def _add_startup(
    founder_id: int,
    name: str,
    *,
    verified: bool = True,
    readiness: bool = True,
) -> int:
    with TestSessionLocal() as session:
        profile = session.scalar(
            select(FounderProfile).where(FounderProfile.user_id == founder_id)
        )
        if profile is None:
            profile = FounderProfile(
                user_id=founder_id,
                consent_version="test-v1",
            )
            session.add(profile)
            session.flush()
        startup = Startup(
            founder_profile_id=profile.id,
            name=name,
            description=f"A fictional startup named {name}.",
            sector="fintech",
            stage="mvp",
            location="Lahore",
            business_model="B2B SaaS",
            traction_summary="Pilot customers are testing the product.",
            customer_count=3,
            skills=["payments"],
            is_verified=verified,
        )
        session.add(startup)
        session.flush()
        if readiness:
            session.add(
                ReadinessAssessment(
                    startup_id=startup.id,
                    rubric_version="test-v1",
                    result={"dimensions": []},
                )
            )
        session.commit()
        return startup.id


def _verify_profile(user_id: int) -> None:
    with TestSessionLocal() as session:
        session.add(
            ProfileVerification(
                user_id=user_id,
                portfolio_url="https://example.test/portfolio",
                secp_entity_name="Example Technologies",
                secp_registration_number="TEST-001",
                status="verified",
                score=0.9,
                band="high",
                signals={"secp_cross_check": "verified"},
                reason="Verified in test setup.",
                threshold_version="test-v1",
                consent_version="test-v1",
                trust_notice_version="test-v1",
            )
        )
        session.commit()


def _add_ecosystem_profile(user_id: int, role: str) -> None:
    with TestSessionLocal() as session:
        session.add(
            EcosystemProfile(
                user_id=user_id,
                sector="fintech",
                stages=["mvp"],
                skills=["payments", "product"],
                availability="open",
                location="Lahore",
                summary=f"A fictional {role} profile for route tests.",
                consent_version="test-v1",
                embedding=[1.0, 0.0],
                embedding_model="test-encoder",
            )
        )
        session.commit()


def _add_match(
    startup_id: int,
    candidate_id: int,
    *,
    status: str = "recommended",
    requester_id: int | None = None,
    founder_accepted: bool = False,
    candidate_accepted: bool = False,
    similarity: float = 0.9,
) -> int:
    with TestSessionLocal() as session:
        record = MatchRecord(
            startup_id=startup_id,
            candidate_user_id=candidate_id,
            factors={"sector_fit": 1.0},
            similarity=similarity,
            score=similarity,
            request_status=status,
            requester_user_id=requester_id,
            founder_accepted=founder_accepted,
            candidate_accepted=candidate_accepted,
        )
        session.add(record)
        session.commit()
        return record.id


def test_mentor_requests_separate_pending_and_active_and_guard_contact():
    _, founder_id = _create_user("founder", "mentor-founder")
    mentor_headers, mentor_id = _create_user("mentor", "request-mentor")
    _add_ecosystem_profile(mentor_id, "mentor")
    _verify_profile(mentor_id)
    pending_startup = _add_startup(founder_id, "Pending Startup")
    active_startup = _add_startup(founder_id, "Active Startup")
    _add_match(
        pending_startup,
        mentor_id,
        status="pending",
        requester_id=founder_id,
        founder_accepted=True,
    )
    _add_match(
        active_startup,
        mentor_id,
        status="accepted",
        requester_id=founder_id,
        founder_accepted=True,
        candidate_accepted=True,
    )

    response = client.get("/api/v1/mentors/me/requests", headers=mentor_headers)

    assert response.status_code == 200, response.text
    payload = response.json()
    assert [item["startup_name"] for item in payload["incoming_requests"]] == [
        "Pending Startup"
    ]
    assert payload["incoming_requests"][0]["contact_email"] is None
    assert [item["startup_name"] for item in payload["active_mentees"]] == [
        "Active Startup"
    ]
    assert payload["active_mentees"][0]["contact_email"] == "mentor-founder@example.com"


def test_investor_founders_exclude_unverified_and_unready_startups():
    investor_headers, investor_id = _create_user("investor", "read-investor")
    _add_ecosystem_profile(investor_id, "investor")
    _verify_profile(investor_id)
    _, ready_founder_id = _create_user("founder", "ready-founder")
    _, unverified_founder_id = _create_user("founder", "unverified-founder")
    _, unready_founder_id = _create_user("founder", "unready-founder")
    ready_startup = _add_startup(ready_founder_id, "Ready Startup")
    unverified_startup = _add_startup(
        unverified_founder_id, "Unverified Startup", verified=False
    )
    unready_startup = _add_startup(
        unready_founder_id, "Unready Startup", readiness=False
    )
    _add_match(ready_startup, investor_id)
    _add_match(unverified_startup, investor_id)
    _add_match(unready_startup, investor_id)

    response = client.get("/api/v1/investors/me/founders", headers=investor_headers)

    assert response.status_code == 200, response.text
    payload = response.json()
    assert [item["startup_name"] for item in payload["founders"]] == [
        "Ready Startup"
    ]
    assert payload["inbound_requests"] == []
    assert "readiness" not in response.text.casefold()
    assert payload["founders"][0]["contact_email"] is None


def test_talent_matches_include_open_roles_only_and_hide_contact():
    talent_headers, talent_id = _create_user("talent", "role-talent")
    _add_ecosystem_profile(talent_id, "talent")
    _, founder_id = _create_user("founder", "talent-founder")
    startup_id = _add_startup(founder_id, "Talent Startup")
    with TestSessionLocal() as session:
        session.add_all(
            [
                JobListing(
                    startup_id=startup_id,
                    title="Open Backend Role",
                    description="Build backend services for the demo.",
                    employment_type="job",
                    location="Lahore",
                    is_remote=False,
                    status="open",
                ),
                JobListing(
                    startup_id=startup_id,
                    title="Closed Role",
                    description="This role is closed for the demo.",
                    employment_type="internship",
                    location="Lahore",
                    is_remote=True,
                    status="closed",
                ),
            ]
        )
        session.commit()
    _add_match(
        startup_id,
        talent_id,
        status="pending",
        requester_id=founder_id,
        founder_accepted=True,
    )

    response = client.get("/api/v1/talent/me/matches", headers=talent_headers)

    assert response.status_code == 200, response.text
    match = response.json()["matches"][0]
    assert match["request_status"] == "pending"
    assert match["profile_similarity"] == 0.9
    assert [role["title"] for role in match["open_roles"]] == [
        "Open Backend Role"
    ]
    assert "contact_email" not in match or match["contact_email"] is None


def test_matching_me_rejects_admin_and_returns_only_callers_own_record():
    talent_headers, talent_id = _create_user("talent", "own-match-talent")
    _add_ecosystem_profile(talent_id, "talent")
    _, founder_id = _create_user("founder", "own-match-founder")
    startup_id = _add_startup(founder_id, "Own Match Startup")
    _add_match(startup_id, talent_id)
    admin_headers, admin_id = _create_user("mentor", "own-match-admin")
    with TestSessionLocal() as session:
        admin = session.scalar(select(User).where(User.id == admin_id))
        assert admin is not None
        admin.role = "admin"
        session.commit()
    admin_headers, _ = _create_user_token("own-match-admin")

    response = client.get("/api/v1/matching/me", headers=talent_headers)
    denied = client.get("/api/v1/matching/me", headers=admin_headers)

    assert response.status_code == 200, response.text
    assert len(response.json()) == 1
    assert response.json()[0]["candidate_user_id"] == talent_id
    assert response.json()[0]["contact_email"] is None
    assert denied.status_code == 403


def _create_user_token(slug: str) -> tuple[dict[str, str], int]:
    email = f"{slug}@example.com"
    token_response = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "SecurePass123!"},
    )
    assert token_response.status_code == 200, token_response.text
    headers = {"Authorization": f"Bearer {token_response.json()['access_token']}"}
    user_id = client.get("/api/v1/users/me", headers=headers).json()["id"]
    return headers, user_id
