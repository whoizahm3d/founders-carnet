"""Idempotent, fictional demo data for local and presentation environments."""

import hashlib
from datetime import UTC, datetime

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
from app.services.matching import profile_match_text

CONSENT_VERSION = "demo-seed-v1"
_FOUNDERS = (
    ("Bilal Ahmed", "bilal@example.com", "Munshi Books", "Fintech", "Karachi", True),
    ("Tariq Mehmood", "tariq@example.com", "Mehran Works", "B2B SaaS", "Karachi", False),
    ("Daniyal Shah", "daniyal@example.com", "Chenab Pay", "Payments", "Lahore", True),
    ("Sara Malik", "sara@example.com", "Indus Logistics", "Supply chain", "Lahore", True),
    ("Usman Qadir", "usman@example.com", "Ravi Health", "Healthtech", "Lahore", False),
    ("Zainab Raza", "zainab@example.com", "Korangi Tech", "Climate tech", "Islamabad", False),
    ("Haris Khan", "haris@example.com", "Bolan Commerce", "E-commerce", "Karachi", False),
)
_STARTUP_DETAILS = {
    "Munshi Books": {
        "description": "SME accounting software for Pakistani shops and bookkeepers.",
        "financing_stage": "Seed",
        "business_model": "Monthly PKR subscription with optional payment fees",
        "traction": "12 Karachi shops are testing invoicing and ledger workflows.",
        "customers": 12,
        "funding": (4_000_000, 8_000_000),
        "skills": ["fintech", "accounting", "payments"],
        "team_size": 6,
        "is_registered": True,
        "offered_salary": (200_000, 400_000),
        "work_mode": "hybrid",
    },
    "Mehran Works": {
        "description": "B2B SaaS for Pakistani distributors coordinating inventory and orders.",
        "financing_stage": "Pre-seed",
        "business_model": "Monthly PKR subscription per distribution team",
        "traction": "Three distributors are piloting the order workflow.",
        "customers": 3,
        "funding": (1_500_000, 3_000_000),
        "skills": ["b2b saas", "inventory", "operations"],
        "team_size": 3,
        "is_registered": False,
        "offered_salary": (80_000, 200_000),
        "work_mode": "hybrid",
    },
    "Chenab Pay": {
        "description": "Digital merchant billing and payment tools for Lahore retailers.",
        "financing_stage": "Seed",
        "business_model": "Transaction fees with a monthly merchant plan in PKR",
        "traction": "18 merchants are testing digital billing and collections.",
        "customers": 18,
        "funding": (3_000_000, 7_000_000),
        "skills": ["payments", "merchant billing", "fintech"],
        "team_size": 8,
        "is_registered": True,
        "offered_salary": (400_000, 800_000),
        "work_mode": "onsite",
    },
    "Indus Logistics": {
        "description": "Supply-chain coordination for regional wholesalers and retailers.",
        "financing_stage": "Seed",
        "business_model": "Per-shipment fee and a monthly PKR operations plan",
        "traction": "Two Lahore wholesalers are piloting shipment tracking.",
        "customers": 2,
        "funding": (5_000_000, 9_000_000),
        "skills": ["supply chain", "logistics", "operations"],
        "team_size": 5,
        "is_registered": True,
        "offered_salary": (200_000, 400_000),
        "work_mode": "onsite",
    },
    "Ravi Health": {
        "description": "Clinic workflow software for appointment and follow-up management.",
        "financing_stage": "Pre-seed",
        "business_model": "Monthly PKR subscription per clinic",
        "traction": "Two clinics are reviewing a prototype with staff.",
        "customers": 2,
        "funding": (1_000_000, 2_500_000),
        "skills": ["healthtech", "clinic operations", "software"],
        "team_size": 2,
        "is_registered": False,
        "offered_salary": (80_000, 200_000),
        "work_mode": "remote",
    },
    "Korangi Tech": {
        "description": "Energy monitoring software for small commercial buildings.",
        "financing_stage": "Pre-seed",
        "business_model": "Monthly PKR subscription per monitored site",
        "traction": "One Islamabad building is testing the monitoring dashboard.",
        "customers": 1,
        "funding": (1_000_000, 2_000_000),
        "skills": ["climate tech", "energy", "software"],
        "team_size": 2,
        "is_registered": False,
        "offered_salary": (25_000, 60_000),
        "work_mode": "remote",
    },
    "Bolan Commerce": {
        "description": "Online ordering tools for independent Pakistani retailers.",
        "financing_stage": "Pre-seed",
        "business_model": "Merchant subscription and transaction fees in PKR",
        "traction": "Five Karachi retailers are testing the catalogue workflow.",
        "customers": 5,
        "funding": (1_500_000, 3_000_000),
        "skills": ["e-commerce", "retail", "payments"],
        "team_size": 4,
        "is_registered": False,
        "offered_salary": (80_000, 200_000),
        "work_mode": "onsite",
    },
}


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


def seed_demo(db: Session, password: str, *, encoder=None) -> None:
    """Seed deterministic demo records without touching non-demo accounts."""
    if len(password) < 12:
        raise ValueError("DEMO_SEED_PASSWORD must contain at least 12 characters")
    if encoder is None:
        raise ValueError("A configured embedding encoder is required to seed demo matches")

    now = datetime.now(UTC).replace(tzinfo=None)
    accounts: dict[str, User] = {}
    founders: dict[str, tuple[User, Startup]] = {}
    for name, email, startup_name, sector, location, verified in _FOUNDERS:
        details = _STARTUP_DETAILS[startup_name]
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            user = User(
                email=email,
                full_name=name,
                hashed_password=hash_password(password),
                role="founder",
                email_verified_at=now,
            )
            db.add(user)
            db.flush()
        else:
            _validate_seed_role(user, "founder", email)
            user.full_name = name
            if user.email_verified_at is None:
                user.email_verified_at = now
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
                description=(
                    f"{details['description']} Financing stage: "
                    f"{details['financing_stage']}."
                ),
                sector=sector,
                stage="mvp",
                location=location,
                business_model=details["business_model"],
                traction_summary=details["traction"],
                customer_count=details["customers"],
                skills=details["skills"],
                funding_need_min=details["funding"][0],
                funding_need_max=details["funding"][1],
                team_size=details["team_size"],
                is_registered=details["is_registered"],
                offered_salary_min=details["offered_salary"][0],
                offered_salary_max=details["offered_salary"][1],
                work_mode=details["work_mode"],
                is_verified=verified,
            )
            db.add(startup)
            db.flush()
        else:
            startup.founder_profile_id = profile.id
            startup.description = (
                f"{details['description']} Financing stage: "
                f"{details['financing_stage']}."
            )
            startup.sector = sector
            startup.stage = "mvp"
            startup.location = location
            startup.business_model = details["business_model"]
            startup.traction_summary = details["traction"]
            startup.customer_count = details["customers"]
            startup.skills = details["skills"]
            startup.funding_need_min = details["funding"][0]
            startup.funding_need_max = details["funding"][1]
            startup.team_size = details["team_size"]
            startup.is_registered = details["is_registered"]
            startup.offered_salary_min = details["offered_salary"][0]
            startup.offered_salary_max = details["offered_salary"][1]
            startup.work_mode = details["work_mode"]
            startup.is_verified = verified
        founders[startup_name] = (user, startup)

    hamza = _get_role_user(db, "Hamza Rauf", "hamza@example.com", "talent", password)
    asad = _get_role_user(db, "Asad Khan", "asad@example.com", "mentor", password)
    sana = _get_role_user(db, "Sana Rauf", "sana@example.com", "investor", password)
    maryam = _get_role_user(db, "Maryam Siddiqui", "maryam@example.com", "admin", password)
    for user in (hamza, asad, sana, maryam):
        accounts[user.email] = user
        _one_or_create(
            db, ConsentRecord,
            (ConsentRecord.user_id == user.id) & (ConsentRecord.consent_type == "non_essential_processing"),
            {"user_id": user.id, "consent_type": "non_essential_processing", "consent_version": "registration-v1", "source": "demo"},
        )
    _one_or_create(
        db, TalentProfile, TalentProfile.user_id == hamza.id,
        {
            "user_id": hamza.id,
            "github_url": None,
            "headline": "Backend developer",
            "experience": [{"title": "Backend developer", "skills": ["PostgreSQL", "distributed queues"]}],
            "education": [],
            "expected_salary_min": 200_000,
            "expected_salary_max": 400_000,
            "preferred_work_mode": "hybrid",
            "employment_type": "full_time",
            "consent_version": "talent-profile-v1",
        },
    )
    for user, sector, stages, skills, summary, location, ticket_min, ticket_max in (
        (asad, "Fintech", ["mvp", "growth"], ["product ops", "unit economics", "go-to-market"], "Former VP Product at fictional Sindhu Pay, advising B2B SaaS and fintech teams on product operations, unit economics and go-to-market.", "Karachi", None, None),
        (sana, "Fintech", ["idea", "mvp", "growth"], ["angel investing", "digital commerce", "payments"], "Angel investor backing early Pakistani fintech and digital commerce teams.", "Karachi", 2_500_000, 10_000_000),
        (hamza, "B2B SaaS", ["mvp", "growth"], ["backend development", "PostgreSQL", "distributed queues"], "Backend developer in Lahore with experience building PostgreSQL services and distributed job queues.", "Lahore", None, None),
    ):
        _one_or_create(
            db, EcosystemProfile, EcosystemProfile.user_id == user.id,
            {
                "user_id": user.id,
                "sector": sector,
                "stages": stages,
                "skills": skills,
                "availability": "open",
                "ticket_min": ticket_min,
                "ticket_max": ticket_max,
                "location": location,
                "summary": summary,
                "consent_version": "ecosystem-profile-v1",
                "is_open": True,
            },
        )

    _seed_profile_embeddings(db, encoder)

    munshi = founders["Munshi Books"][1]
    chenab = founders["Chenab Pay"][1]
    mehran = founders["Mehran Works"][1]
    indus = founders["Indus Logistics"][1]
    _seed_startup_verification(db, munshi.id)
    _seed_startup_verification(db, chenab.id)
    for startup in (munshi, chenab, indus):
        _one_or_create(
            db, ReadinessAssessment,
            (ReadinessAssessment.startup_id == startup.id) & (ReadinessAssessment.rubric_version == "readiness-v1"),
            {"startup_id": startup.id, "rubric_version": "readiness-v1", "result": _readiness_result()},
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
    now = datetime.now(UTC).replace(tzinfo=None)
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        user = User(
            email=email,
            full_name=name,
            hashed_password=hash_password(password),
            role=role,
            email_verified_at=now,
        )
        db.add(user)
        db.flush()
    else:
        _validate_seed_role(user, role, email)
        user.full_name = name
        if user.email_verified_at is None:
            user.email_verified_at = now
    return user


def _validate_seed_role(user: User, expected_role: str, email: str) -> None:
    if user.role != expected_role:
        raise ValueError(
            f"Demo account {email} already exists with a different role; refusing to change it"
        )


def _seed_profile_embeddings(db: Session, encoder) -> None:
    profiles = db.scalars(select(EcosystemProfile).order_by(EcosystemProfile.id)).all()
    pending = []
    for profile in profiles:
        text = profile_match_text(profile)
        source_hash = hashlib.sha256(text.encode("utf-8")).hexdigest()
        if (
            profile.source_hash == source_hash
            and profile.embedding_model == encoder.model_name
            and profile.embedding is not None
        ):
            continue
        pending.append((profile, text, source_hash))
    if not pending:
        return
    vectors = encoder.encode([text for _, text, _ in pending])
    for (profile, _, source_hash), vector in zip(pending, vectors, strict=True):
        profile.embedding = list(vector)
        profile.embedding_model = encoder.model_name
        profile.source_hash = source_hash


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
    dimensions = (
        "problem_clarity",
        "market_definition",
        "differentiation",
        "business_model_coherence",
        "traction",
        "team",
        "scalability",
    )
    return {
        "overall_score": 3.1,
        "scale": 5,
        "rubric_version": "readiness-v1",
        "dimensions": [
            {
                "dimension": name,
                "score": 3,
                "reasoning": f"The fictional demo profile has developing evidence for {name}.",
                "next_action": f"Validate and document the next milestone for {name}.",
            }
            for name in dimensions
        ],
    }
