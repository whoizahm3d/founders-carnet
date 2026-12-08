from fastapi.testclient import TestClient

from app.database import get_db
from app.main import app
from app.models import Startup

client = TestClient(app)


def create_user(email, role):
    registered = client.post(
        f"/api/v1/auth/register/{role}",
        json={
            "email": email,
            "password": "SecurePass123!",
            "full_name": role.title(),
            "consent_accepted": True,
        },
    )
    assert registered.status_code == 201, registered.text
    login = client.post(
        "/api/v1/auth/login", json={"email": email, "password": "SecurePass123!"}
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def create_startup(founder_headers, name="Job Board Startup"):
    profile = client.put(
        "/api/v1/founders/me/profile",
        headers=founder_headers,
        json={"consent_accepted": True},
    )
    assert profile.status_code == 200, profile.text
    created = client.post(
        "/api/v1/founders/me/startups",
        headers=founder_headers,
        json={
            "name": name,
            "description": "Tools for local delivery businesses.",
            "sector": "logistics",
            "stage": "mvp",
            "location": "Lahore, Pakistan",
            "business_model": "subscription",
            "traction_summary": "Pilot users",
            "customer_count": 12,
        },
    )
    assert created.status_code == 201, created.text
    return created.json()


def set_startup_verified(startup_id):
    db_generator = app.dependency_overrides[get_db]()
    db = next(db_generator)
    startup = db.get(Startup, startup_id)
    startup.is_verified = True
    db.commit()
    try:
        next(db_generator)
    except StopIteration:
        pass


def test_verified_founder_and_talent_complete_listing_application_flow():
    founder = create_user("jobs-founder@example.com", "founder")
    startup = create_startup(founder)
    set_startup_verified(startup["id"])
    talent = create_user("jobs-talent@example.com", "talent")

    created = client.post(
        f"/api/v1/startups/{startup['id']}/jobs",
        headers=founder,
        json={
            "title": "Backend Engineer Intern",
            "description": "Help improve our delivery platform API.",
            "employment_type": "internship",
            "location": "Lahore, Pakistan",
            "is_remote": False,
        },
    )
    assert created.status_code == 201, created.text
    job = created.json()
    assert job["status"] == "open"
    assert job["startup_name"] == "Job Board Startup"

    browse = client.get("/api/v1/jobs", headers=talent)
    assert browse.status_code == 200
    assert browse.json()[0]["id"] == job["id"]
    saved = client.post(f"/api/v1/jobs/{job['id']}/save", headers=talent)
    assert saved.status_code == 200
    assert (
        client.post(f"/api/v1/jobs/{job['id']}/save", headers=talent).status_code == 200
    )
    assert client.get("/api/v1/jobs/saved", headers=talent).json()[0]["id"] == job["id"]

    application = client.post(
        f"/api/v1/jobs/{job['id']}/applications",
        headers=talent,
        json={
            "cover_letter": "I have built Python APIs and would like to contribute.",
        },
    )
    assert application.status_code == 201, application.text
    assert application.json()["status"] == "submitted"
    assert (
        client.post(
            f"/api/v1/jobs/{job['id']}/applications",
            headers=talent,
            json={"cover_letter": "Duplicate"},
        ).status_code
        == 409
    )

    applications = client.get(
        f"/api/v1/startups/{startup['id']}/job-applications", headers=founder
    )
    assert applications.status_code == 200
    assert applications.json()[0]["candidate_email"] is None
    assert (
        client.get(
            f"/api/v1/startups/{startup['id']}/job-applications", headers=talent
        ).status_code
        == 403
    )
    status_update = client.patch(
        f"/api/v1/job-applications/{application.json()['id']}",
        headers=founder,
        json={"status": "reviewing"},
    )
    assert status_update.status_code == 200
    candidate_history = client.get("/api/v1/jobs/applications/me", headers=talent)
    assert candidate_history.json()[0]["status"] == "reviewing"

    closed = client.patch(
        f"/api/v1/jobs/{job['id']}", headers=founder, json={"status": "closed"}
    )
    assert closed.status_code == 200
    assert client.get("/api/v1/jobs", headers=talent).json() == []
    assert (
        client.get("/api/v1/jobs/saved", headers=talent).json()[0]["status"] == "closed"
    )
    assert (
        client.post(
            f"/api/v1/jobs/{job['id']}/applications", headers=talent, json={}
        ).status_code
        == 409
    )

    deleted = client.delete(f"/api/v1/jobs/{job['id']}", headers=founder)
    assert deleted.status_code == 204
    assert client.get("/api/v1/jobs/saved", headers=talent).json() == []
    assert client.get("/api/v1/jobs/applications/me", headers=talent).json() == []


def test_unverified_or_non_owner_founder_cannot_manage_job_listings():
    founder = create_user("jobs-unverified@example.com", "founder")
    startup = create_startup(founder)
    talent = create_user("jobs-unverified-talent@example.com", "talent")

    unverified_publish = client.post(f"/api/v1/startups/{startup['id']}/jobs", headers=founder, json={
        "title": "Developer",
        "description": "Help us build.",
        "employment_type": "job",
        "location": "Lahore",
    })
    assert unverified_publish.status_code == 403
    assert unverified_publish.json()["detail"] == "Startup is not verified"

    set_startup_verified(startup["id"])
    created = client.post(
        f"/api/v1/startups/{startup['id']}/jobs",
        headers=founder,
        json={
            "title": "Developer",
            "description": "Help us build.",
            "employment_type": "job",
            "location": "Lahore",
        },
    )
    assert created.status_code == 201
    other_founder = create_user("jobs-other-owner@example.com", "founder")
    assert (
        client.delete(
            f"/api/v1/jobs/{created.json()['id']}", headers=other_founder
        ).status_code
        == 404
    )
    assert (
        client.patch(
            f"/api/v1/jobs/{created.json()['id']}",
            headers=other_founder,
            json={"status": "closed"},
        ).status_code
        == 404
    )
    assert (
        client.get(
            f"/api/v1/startups/{startup['id']}/job-applications", headers=other_founder
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/v1/jobs/{created.json()['id']}/applications",
            headers=founder,
            json={},
        ).status_code
        == 403
    )
    assert client.get("/api/v1/jobs", headers=founder).status_code == 403
    assert (
        client.get("/api/v1/jobs", headers=talent).json()[0]["id"]
        == created.json()["id"]
    )


def test_open_listing_cannot_be_saved_after_startup_loses_verification():
    founder = create_user("jobs-verification-revoked-founder@example.com", "founder")
    startup = create_startup(founder)
    set_startup_verified(startup["id"])
    talent = create_user("jobs-verification-revoked-talent@example.com", "talent")
    created = client.post(
        f"/api/v1/startups/{startup['id']}/jobs",
        headers=founder,
        json={
            "title": "Backend Engineer",
            "description": "Help improve our delivery platform API.",
            "employment_type": "job",
            "location": "Lahore, Pakistan",
        },
    )
    assert created.status_code == 201, created.text

    db_generator = app.dependency_overrides[get_db]()
    db = next(db_generator)
    db.get(Startup, startup["id"]).is_verified = False
    db.commit()
    try:
        saved = client.post(f"/api/v1/jobs/{created.json()['id']}/save", headers=talent)
    finally:
        try:
            next(db_generator)
        except StopIteration:
            pass

    assert saved.status_code == 404


def test_job_listing_rejects_whitespace_only_required_fields_on_create_and_patch():
    founder = create_user("jobs-blank-fields-founder@example.com", "founder")
    startup = create_startup(founder)
    set_startup_verified(startup["id"])
    valid_listing = {
        "title": "Backend Engineer",
        "description": "Help improve our delivery platform API.",
        "employment_type": "job",
        "location": "Lahore, Pakistan",
    }

    for field in ("title", "description", "location"):
        invalid_create = {**valid_listing, field: "   "}
        created = client.post(
            f"/api/v1/startups/{startup['id']}/jobs",
            headers=founder,
            json=invalid_create,
        )
        assert created.status_code == 422, f"{field} was accepted on create"

    created = client.post(
        f"/api/v1/startups/{startup['id']}/jobs", headers=founder, json=valid_listing
    )
    assert created.status_code == 201, created.text
    for field in ("title", "description", "location"):
        updated = client.patch(
            f"/api/v1/jobs/{created.json()['id']}", headers=founder, json={field: "   "}
        )
        assert updated.status_code == 422, f"{field} was accepted on patch"


def test_screening_questions_phone_snapshot_resume_and_contact_sharing():
    from app.models import EcosystemProfile, ResumeOptimization, TalentProfile, User

    founder = create_user("rich-founder@example.com", "founder")
    other_founder = create_user("rich-other-founder@example.com", "founder")
    startup = create_startup(founder, name="Karachi Logistics")
    set_startup_verified(startup["id"])

    talent_a = create_user("rich-talent-a@example.com", "talent")
    talent_b = create_user("rich-talent-b@example.com", "talent")

    # Reject > 5 screening questions
    too_many = client.post(
        f"/api/v1/startups/{startup['id']}/jobs",
        headers=founder,
        json={
            "title": "Product Engineer",
            "description": "Build logistics tools for Karachi and Lahore.",
            "employment_type": "job",
            "location": "Karachi, Pakistan",
            "screening_questions": [f"Question number {i}?" for i in range(1, 7)],
        },
    )
    assert too_many.status_code == 422

    # Save valid screening questions
    questions = [
        "What Python or FastAPI systems have you shipped?",
        "Are you available for hybrid work in Karachi?",
    ]
    created_job = client.post(
        f"/api/v1/startups/{startup['id']}/jobs",
        headers=founder,
        json={
            "title": "Product Engineer",
            "description": "Build logistics tools for Karachi and Lahore.",
            "employment_type": "job",
            "location": "Karachi, Pakistan",
            "screening_questions": questions,
        },
    )
    assert created_job.status_code == 201, created_job.text
    job_id = created_job.json()["id"]
    assert created_job.json()["screening_questions"] == questions

    # Seed TalentProfile, EcosystemProfile, and ResumeOptimization for talent_a and talent_b
    db_gen = app.dependency_overrides[get_db]()
    db = next(db_gen)
    try:
        user_a = db.query(User).filter(User.email == "rich-talent-a@example.com").one()
        user_b = db.query(User).filter(User.email == "rich-talent-b@example.com").one()
        db.add(
            TalentProfile(
                user_id=user_a.id,
                headline="Senior Backend Engineer",
                experience=[{"role": "Backend Dev", "company": "PayPak", "years": 3}],
                education=[{"degree": "BS CS", "institution": "FAST NUCES"}],
                linkedin_url="https://linkedin.com/in/talenta",
                portfolio_url="https://talenta.pk",
                github_url="https://github.com/talenta",
                consent_version="v1",
            )
        )
        db.add(
            EcosystemProfile(
                user_id=user_a.id,
                sector="fintech",
                stages=["mvp"],
                skills=["python", "fastapi", "postgresql"],
                availability="full_time",
                location="Karachi",
                summary="Backend engineer",
                consent_version="v1",
            )
        )
        resume_a = ResumeOptimization(
            user_id=user_a.id,
            storage_key="a" * 32,
            file_sha256="b" * 64,
            target_role="Backend Engineer",
            processing_consent_version="v1",
            status="completed",
            suggestions=[{"section": "Summary", "rationale": "Quantify impact"}],
            prompt_version="v1",
            model_name="gemini-3.1-flash-lite",
        )
        resume_b = ResumeOptimization(
            user_id=user_b.id,
            storage_key="c" * 32,
            file_sha256="d" * 64,
            target_role="Frontend Engineer",
            processing_consent_version="v1",
            status="completed",
            suggestions=[],
            prompt_version="v1",
            model_name="gemini-3.1-flash-lite",
        )
        db.add_all([resume_a, resume_b])
        db.commit()
        db.refresh(resume_a)
        db.refresh(resume_b)
        resume_a_id = resume_a.id
        resume_b_id = resume_b.id
    finally:
        try:
            next(db_gen)
        except StopIteration:
            pass

    # Invalid phone -> 422
    bad_phone = client.post(
        f"/api/v1/jobs/{job_id}/applications",
        headers=talent_a,
        json={
            "phone": "12345",
            "answers": [
                {"question": questions[0], "answer": "Shipped FastAPI services."},
                {"question": questions[1], "answer": "Yes, in Karachi."},
            ],
        },
    )
    assert bad_phone.status_code == 422

    # Missing screening answer -> 422 naming the question
    missing_answer = client.post(
        f"/api/v1/jobs/{job_id}/applications",
        headers=talent_a,
        json={
            "phone": "0300 1234567",
            "answers": [
                {"question": questions[0], "answer": "Shipped FastAPI services."},
            ],
        },
    )
    assert missing_answer.status_code == 422
    assert questions[1] in missing_answer.json()["detail"]

    # Foreign resume_optimization_id -> 404
    foreign_resume = client.post(
        f"/api/v1/jobs/{job_id}/applications",
        headers=talent_a,
        json={
            "resume_optimization_id": resume_b_id,
            "answers": [
                {"question": questions[0], "answer": "Shipped FastAPI services."},
                {"question": questions[1], "answer": "Yes, in Karachi."},
            ],
        },
    )
    assert foreign_resume.status_code == 404

    # Apply with share_contact=False -> phone normalized, hidden on founder read
    app_a = client.post(
        f"/api/v1/jobs/{job_id}/applications",
        headers=talent_a,
        json={
            "cover_letter": "Excited to join Karachi Logistics.",
            "phone": "0300-1234567",
            "share_contact": False,
            "resume_optimization_id": resume_a_id,
            "answers": [
                {"question": questions[0], "answer": "Shipped FastAPI services."},
                {"question": questions[1], "answer": "Yes, in Karachi."},
            ],
        },
    )
    assert app_a.status_code == 201, app_a.text
    body_a = app_a.json()
    assert body_a["phone"] is None
    assert body_a["candidate_email"] is None
    assert body_a["profile_snapshot"]["headline"] == "Senior Backend Engineer"
    assert body_a["profile_snapshot"]["skills"] == ["python", "fastapi", "postgresql"]
    assert body_a["resume_summary"]["target_role"] == "Backend Engineer"

    # Apply as talent_b with share_contact=True -> phone and email visible to founder
    app_b = client.post(
        f"/api/v1/jobs/{job_id}/applications",
        headers=talent_b,
        json={
            "phone": "+92 321 7654321",
            "share_contact": True,
            "answers": [
                {"question": questions[0], "answer": "Built billing APIs."},
                {"question": questions[1], "answer": "Yes."},
            ],
        },
    )
    assert app_b.status_code == 201, app_b.text

    founder_apps = client.get(
        f"/api/v1/startups/{startup['id']}/job-applications", headers=founder
    )
    assert founder_apps.status_code == 200
    rows_by_id = {row["id"]: row for row in founder_apps.json()}
    assert rows_by_id[body_a["id"]]["phone"] is None
    assert rows_by_id[body_a["id"]]["candidate_email"] is None
    assert rows_by_id[app_b.json()["id"]]["phone"] == "+923217654321"
    assert rows_by_id[app_b.json()["id"]]["candidate_email"] == "rich-talent-b@example.com"

    # Another founder cannot read applications of this listing
    assert (
        client.get(
            f"/api/v1/startups/{startup['id']}/job-applications", headers=other_founder
        ).status_code
        == 404
    )


def test_withdraw_application_allowed_blocked_and_non_owner():
    founder = create_user("withdraw-founder@example.com", "founder")
    startup = create_startup(founder, name="Withdraw Startup")
    set_startup_verified(startup["id"])
    talent = create_user("withdraw-talent@example.com", "talent")
    other_talent = create_user("withdraw-other@example.com", "talent")

    job_res = client.post(
        f"/api/v1/startups/{startup['id']}/jobs",
        headers=founder,
        json={
            "title": "QA Engineer",
            "description": "Test web and mobile releases.",
            "employment_type": "job",
            "location": "Lahore",
        },
    )
    assert job_res.status_code == 201
    job_id = job_res.json()["id"]

    app_1 = client.post(
        f"/api/v1/jobs/{job_id}/applications",
        headers=talent,
        json={"cover_letter": "Ready to help."},
    )
    assert app_1.status_code == 201
    app_1_id = app_1.json()["id"]

    # Non-owner gets 404
    assert (
        client.patch(
            f"/api/v1/jobs/applications/{app_1_id}/withdraw",
            headers=other_talent,
        ).status_code
        == 404
    )

    # Owner can withdraw from submitted
    withdrawn = client.patch(
        f"/api/v1/jobs/applications/{app_1_id}/withdraw",
        headers=talent,
    )
    assert withdrawn.status_code == 200
    assert withdrawn.json()["status"] == "withdrawn"

    # Second application moved to accepted cannot be withdrawn -> 409
    app_2 = client.post(
        f"/api/v1/jobs/{job_id}/applications",
        headers=other_talent,
        json={"cover_letter": "Second candidate."},
    )
    assert app_2.status_code == 201
    app_2_id = app_2.json()["id"]
    accepted = client.patch(
        f"/api/v1/job-applications/{app_2_id}",
        headers=founder,
        json={"status": "accepted"},
    )
    assert accepted.status_code == 200
    blocked = client.patch(
        f"/api/v1/jobs/applications/{app_2_id}/withdraw",
        headers=other_talent,
    )
    assert blocked.status_code == 409
