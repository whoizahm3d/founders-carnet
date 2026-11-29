"""Idempotent, fictional demo data for local and presentation environments."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.feature_models import (
    EcosystemProfile,
    JobApplication,
    JobListing,
    MatchRecord,
    ProfileVerification,
    ReadinessAssessment,
    StartupVerificationRequest,
    TalentProfile,
    VerificationAppeal,
    VerificationDecision,
)
from app.models import ConsentRecord, FounderProfile, Startup, User
from app.security import hash_password

CONSENT_VERSION = "demo-seed-v1"
_FOUNDERS = (
    ("Bilal Ahmed", "bilal@example.com", "Munshi Books", "Fintech", "Karachi", True),
    ("Tariq Hussain", "tariq@example.com", "Mehran Works", "B2B SaaS", "Karachi", False),
    ("Daniyal Shah", "daniyal@example.com", "Chenab Pay", "Payments", "Lahore", True),
    ("Sara Malik", "sara@example.com", "Indus Logistics", "Supply chain", "Lahore", True),
    ("Usman Raza", "usman@example.com", "Ravi Health", "Healthtech", "Lahore", False),
    ("Zainab Noor", "zainab@example.com", "Korangi Tech", "Climate tech", "Islamabad", False),
    ("Haris Khan", "haris@example.com", "Bolan Commerce", "E-commerce", "Karachi", False),
)


def _one_or_create(
    db: Session, model: type, predicate: object, values: dict[str, object]
) -> object:
    row = db.scalar(select(model).where(predicate))  # type: ignore[arg-type]
    if row is None:
        row = model(**values)
        db.add(row)
        db.flush()
    else:
        for key, value in values.items():
            if key not in {"user_id", "startup_id", "candidate_user_id", "verification_id"}:
                setattr(row, key, value)
    return row


def seed_demo(db: Session, password: str) -> None:
    """Seed deterministic demo records without touching non-demo accounts."""
    if len(password) < 12:
        raise ValueError("DEMO_SEED_PASSWORD must contain at least 12 characters")

    accounts: dict[str, User] = {}
    founders: dict[str, tuple[User, Startup]] = {}
    for name, email, startup_name, sector, location, verified in _FOUNDERS:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            user = User(
                email=email,
                full_name=name,
                hashed_password=hash_password(password),
                role="founder",
            )
            db.add(user)
            db.flush()
        else:
            user.full_name = name
            user.role = "founder"
        accounts[email] = user
        _one_or_create(
            db,
            ConsentRecord,
            (ConsentRecord.user_id == user.id)
            & (ConsentRecord.consent_type == "non_essential_processing"),
            {"user_id": user.id, "consent_type": "non_essential_processing", "consent_version": "registration-v1", "source": "demo"},
        )
        profile = _one_or_create(
            db,
            FounderProfile,
            FounderProfile.user_id == user.id,
            {"user_id": user.id, "bio": f"Founder building {startup_name}.", "location": location, "consent_version": "founder-profile-v1"},
        )
        startup = db.scalar(select(Startup).where(Startup.name == startup_name))
        if startup is None:
            startup = Startup(
                founder_profile_id=profile.id,
                name=startup_name,
                description=f"A fictional {sector} startup at the MVP stage. Financing stage: Seed.",
                sector=sector,
                stage="mvp",
                location=location,
                business_model="Subscription and transaction fees",
                traction_summary="Early pilot customers and an active product roadmap.",
                customer_count=12,
                skills=[sector.lower(), "product"],
                is_verified=verified,
            )
            db.add(startup)
            db.flush()
        else:
            startup.founder_profile_id = profile.id
            startup.sector = sector
            startup.location = location
            startup.is_verified = verified
        founders[startup_name] = (user, startup)

    hamza = _get_role_user(db, "Hamza Rauf", "hamza@example.com", "talent", password)
    asad = _get_role_user(db, "Asad Khan", "asad@example.com", "mentor", password)
    sana = _get_role_user(db, "Sana Rauf", "sana@example.com", "investor", password)
    for user in (hamza, asad, sana):
        accounts[user.email] = user
        _one_or_create(
            db, ConsentRecord,
            (ConsentRecord.user_id == user.id) & (ConsentRecord.consent_type == "non_essential_processing"),
            {"user_id": user.id, "consent_type": "non_essential_processing", "consent_version": "registration-v1", "source": "demo"},
        )
    _one_or_create(
        db, TalentProfile, TalentProfile.user_id == hamza.id,
        {"user_id": hamza.id, "github_url": "https://github.com/example", "consent_version": "talent-profile-v1"},
    )
    for user, sector, stages, skills, summary in (
        (asad, "Fintech", ["mvp", "growth"], ["mentoring", "strategy"], "Experienced startup mentor focused on fintech teams."),
        (sana, "Supply chain", ["mvp", "growth"], ["investment", "operations"], "Early-stage investor focused on Pakistani startups."),
        (hamza, "B2B SaaS", ["mvp", "growth"], ["Python", "FastAPI", "PostgreSQL"], "Backend engineer seeking a startup role."),
    ):
        _one_or_create(
            db, EcosystemProfile, EcosystemProfile.user_id == user.id,
            {"user_id": user.id, "sector": sector, "stages": stages, "skills": skills, "availability": "available", "location": "Pakistan", "summary": summary, "consent_version": "ecosystem-profile-v1", "is_open": True},
        )

    munshi = founders["Munshi Books"][1]
    chenab = founders["Chenab Pay"][1]
    mehran = founders["Mehran Works"][1]
    indus = founders["Indus Logistics"][1]
    _seed_startup_verification(db, munshi.id)
    _seed_startup_verification(db, chenab.id)
    for startup in (munshi, chenab, indus):
        _one_or_create(
            db, ReadinessAssessment,
            (ReadinessAssessment.startup_id == startup.id) & (ReadinessAssessment.rubric_version == "demo-v1"),
            {"startup_id": startup.id, "rubric_version": "demo-v1", "result": _readiness_result()},
        )
    _seed_match(db, munshi, sana, .92, "recommended", None, False, False)
    _seed_match(db, munshi, asad, .88, "pending", founders["Munshi Books"][0].id, False, False)
    _seed_match(db, indus, sana, .90, "pending", founders["Indus Logistics"][0].id, False, False)
    _seed_match(db, indus, asad, .94, "recommended", None, False, False)
    _seed_match(db, mehran, hamza, .91, "accepted", founders["Mehran Works"][0].id, True, True)

    jobs: dict[str, JobListing] = {}
    for startup, title, description in (
        (munshi, "Lead Backend Engineer", "Build accounting and payments services for small businesses."),
        (chenab, "Core banking backend", "Build reliable payment processing and ledger services."),
        (mehran, "Backend Engineer", "Build APIs for a growing B2B SaaS product."),
    ):
        job = db.scalar(select(JobListing).where(JobListing.startup_id == startup.id, JobListing.title == title))
        if job is None:
            job = JobListing(startup_id=startup.id, title=title, description=description, employment_type="job", location=startup.location, is_remote=True, status="open")
            db.add(job)
            db.flush()
        jobs[title] = job
    for title, status in (("Backend Engineer", "accepted"), ("Core banking backend", "reviewing")):
        job = jobs[title]
        app = db.scalar(select(JobApplication).where(JobApplication.job_id == job.id, JobApplication.candidate_user_id == hamza.id))
        if app is None:
            db.add(JobApplication(job_id=job.id, candidate_user_id=hamza.id, status=status, cover_letter="I build backend services with Python and FastAPI."))
        else:
            app.status = status

    _seed_profile_review(db, hamza, "appeal_pending")
    _seed_profile_review(db, asad, "verified")
    _seed_profile_review(db, sana, "verified")
    hamza_verification = db.scalar(select(ProfileVerification).where(ProfileVerification.user_id == hamza.id))
    appeal = db.scalar(select(VerificationAppeal).where(VerificationAppeal.verification_id == hamza_verification.id))
    if appeal is None:
        db.add(VerificationAppeal(verification_id=hamza_verification.id, reason="The submitted profile details need another review.", added_evidence="Additional public work samples are attached to the demo profile.", status="pending"))
    for user in (asad, sana):
        verification = db.scalar(select(ProfileVerification).where(ProfileVerification.user_id == user.id))
        decision = db.scalar(select(VerificationDecision).where(VerificationDecision.verification_id == verification.id, VerificationDecision.reason == "Fictional demo verification decision."))
        if decision is None:
            db.add(VerificationDecision(verification_id=verification.id, reviewer_user_id=None, decision="auto_verified", reason="Fictional demo verification decision.", score=.92, band="high", signals={}, threshold_version="demo-v1"))
    db.commit()


def _get_role_user(db: Session, name: str, email: str, role: str, password: str) -> User:
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(email=email, full_name=name, hashed_password=hash_password(password), role=role)
        db.add(user)
        db.flush()
    else:
        user.full_name = name
        user.role = role
    return user


def _seed_match(db: Session, startup: Startup, candidate: User, similarity: float, status: str, requester: int | None, founder_accepted: bool, candidate_accepted: bool) -> None:
    row = db.scalar(select(MatchRecord).where(MatchRecord.startup_id == startup.id, MatchRecord.candidate_user_id == candidate.id))
    values = {"startup_id": startup.id, "candidate_user_id": candidate.id, "factors": {"sector": similarity}, "similarity": similarity, "score": similarity, "founder_accepted": founder_accepted, "candidate_accepted": candidate_accepted, "request_status": status, "requester_user_id": requester}
    if row is None:
        db.add(MatchRecord(**values))
    else:
        for key, value in values.items():
            setattr(row, key, value)


def _seed_startup_verification(db: Session, startup_id: int) -> None:
    approved = db.scalar(select(StartupVerificationRequest).where(StartupVerificationRequest.startup_id == startup_id, StartupVerificationRequest.status == "approved"))
    if approved is None:
        db.add(StartupVerificationRequest(startup_id=startup_id, status="approved", note="Demo historical approval", reason="Fictional demo approval"))
        db.flush()
    pending = db.scalar(select(StartupVerificationRequest).where(StartupVerificationRequest.startup_id == startup_id, StartupVerificationRequest.status == "pending"))
    if pending is None:
        db.add(StartupVerificationRequest(startup_id=startup_id, status="pending", note="Demo re-review request"))


def _seed_profile_review(db: Session, user: User, status: str) -> None:
    values = {"user_id": user.id, "portfolio_url": "https://example.com/demo", "status": status, "score": .92, "band": "high", "signals": {}, "reason": "Fictional demo profile review.", "threshold_version": "demo-v1", "consent_version": "profile-verification-consent-v1", "trust_notice_version": "demo-v1"}
    _one_or_create(db, ProfileVerification, ProfileVerification.user_id == user.id, values)


def _readiness_result() -> dict[str, object]:
    dimensions = ("team", "market", "product", "traction", "business_model", "financials", "governance")
    scores = (3, 3, 3, 3, 3, 3, 4)
    return {"overall_score": 3.1, "scale": 5, "dimensions": [{"name": name, "score": score, "reasoning": f"Demo assessment of {name} evidence.", "next_action": f"Document the next milestone for {name}."} for name, score in zip(dimensions, scores, strict=True)]}
