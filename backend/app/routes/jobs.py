"""Startup job listings and talent applications (FR-6, FR-24, FR-25, NFR-5)."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import require_roles
from app.job_schemas import (
    FounderJobApplicationRead,
    JobApplicationCreate,
    JobApplicationStatusUpdate,
    JobListingCreate,
    JobListingPatch,
    JobListingRead,
    ProfileSnapshotRead,
    ResumeSummaryRead,
    ScreeningAnswer,
    TalentJobApplicationRead,
)
from app.models import (
    EcosystemProfile,
    FounderProfile,
    JobApplication,
    JobListing,
    JobSave,
    ResumeOptimization,
    Startup,
    TalentProfile,
    User,
)

router = APIRouter(prefix="/api/v1", tags=["jobs"])
FounderDep = Annotated[User, Depends(require_roles("founder"))]
TalentDep = Annotated[User, Depends(require_roles("talent"))]
SessionDep = Annotated[Session, Depends(get_db)]


def _owned_verified_startup(session: Session, startup_id: int, user_id: int) -> Startup:
    startup = session.scalar(
        select(Startup).join(FounderProfile).where(
            Startup.id == startup_id, FounderProfile.user_id == user_id
        )
    )
    if startup is None:
        raise HTTPException(status_code=404, detail="Startup not found")
    if not startup.is_verified:
        raise HTTPException(status_code=403, detail="Startup is not verified")
    return startup


def _owned_listing(session: Session, job_id: int, user_id: int) -> JobListing:
    listing = session.scalar(
        select(JobListing)
        .join(Startup, JobListing.startup_id == Startup.id)
        .join(FounderProfile, Startup.founder_profile_id == FounderProfile.id)
        .where(
            JobListing.id == job_id,
            FounderProfile.user_id == user_id,
        )
    )
    if listing is None:
        raise HTTPException(status_code=404, detail="Job listing not found")
    startup = session.get(Startup, listing.startup_id)
    if startup is None or not startup.is_verified:
        raise HTTPException(status_code=403, detail="Startup is not verified")
    return listing


def _listing_read(session: Session, listing: JobListing) -> JobListingRead:
    startup_name = session.scalar(
        select(Startup.name).where(Startup.id == listing.startup_id)
    )
    return JobListingRead(
        id=listing.id,
        startup_id=listing.startup_id,
        startup_name=startup_name,
        title=listing.title,
        description=listing.description,
        employment_type=listing.employment_type,
        location=listing.location,
        is_remote=listing.is_remote,
        screening_questions=listing.screening_questions,
        status=listing.status,
        created_at=listing.created_at,
        updated_at=listing.updated_at,
    )


def _build_profile_snapshot(session: Session, user_id: int) -> dict[str, object]:
    talent_profile = session.scalar(
        select(TalentProfile).where(TalentProfile.user_id == user_id)
    )
    ecosystem_profile = session.scalar(
        select(EcosystemProfile).where(EcosystemProfile.user_id == user_id)
    )
    return {
        "headline": talent_profile.headline if talent_profile else None,
        "skills": list(ecosystem_profile.skills)
        if ecosystem_profile and ecosystem_profile.skills
        else [],
        "experience": list(talent_profile.experience)
        if talent_profile and talent_profile.experience
        else [],
        "education": list(talent_profile.education)
        if talent_profile and talent_profile.education
        else [],
        "linkedin_url": talent_profile.linkedin_url if talent_profile else None,
        "portfolio_url": talent_profile.portfolio_url if talent_profile else None,
        "github_url": talent_profile.github_url if talent_profile else None,
    }


def _build_resume_summary(
    session: Session, resume_optimization_id: int | None
) -> ResumeSummaryRead | None:
    if resume_optimization_id is None:
        return None
    record = session.get(ResumeOptimization, resume_optimization_id)
    if record is None:
        return None
    priority_fixes: list[str] = []
    ats_score_note: str | None = None
    if isinstance(record.tailored_result, dict):
        raw_fixes = record.tailored_result.get("priority_fixes")
        if isinstance(raw_fixes, list):
            priority_fixes = [str(x) for x in raw_fixes[:3] if str(x).strip()]
        raw_note = record.tailored_result.get("summary_suggestion")
        if isinstance(raw_note, str) and raw_note.strip():
            ats_score_note = raw_note.strip()
    if not priority_fixes and isinstance(record.suggestions, list):
        for item in record.suggestions[:3]:
            if isinstance(item, dict):
                label = item.get("section") or item.get("rationale") or item.get("suggested")
                if isinstance(label, str) and label.strip():
                    priority_fixes.append(label.strip())
    return ResumeSummaryRead(
        id=record.id,
        target_role=record.target_role,
        status=record.status,
        created_at=record.created_at,
        priority_fixes=priority_fixes,
        ats_score_note=ats_score_note,
    )


def _talent_application_read(
    session: Session,
    application: JobApplication,
    listing: JobListing,
    startup_name: str,
    candidate_email: str | None,
) -> TalentJobApplicationRead:
    return TalentJobApplicationRead(
        id=application.id,
        job_id=listing.id,
        job_title=listing.title,
        startup_id=listing.startup_id,
        startup_name=startup_name,
        status=application.status,
        cover_letter=application.cover_letter,
        phone=application.phone if application.share_contact else None,
        share_contact=application.share_contact,
        candidate_email=candidate_email if application.share_contact else None,
        resume_optimization_id=application.resume_optimization_id,
        resume_summary=_build_resume_summary(session, application.resume_optimization_id),
        answers=[ScreeningAnswer(**item) for item in application.answers]
        if application.answers
        else None,
        profile_snapshot=ProfileSnapshotRead(**application.profile_snapshot)
        if application.profile_snapshot
        else None,
        created_at=application.created_at,
        updated_at=application.updated_at,
    )


def _founder_application_read(
    session: Session,
    application: JobApplication,
    candidate: User,
) -> FounderJobApplicationRead:
    return FounderJobApplicationRead(
        id=application.id,
        job_id=application.job_id,
        candidate_user_id=candidate.id,
        candidate_full_name=candidate.full_name,
        candidate_email=candidate.email if application.share_contact else None,
        phone=application.phone if application.share_contact else None,
        share_contact=application.share_contact,
        status=application.status,
        cover_letter=application.cover_letter,
        resume_optimization_id=application.resume_optimization_id,
        resume_summary=_build_resume_summary(session, application.resume_optimization_id),
        answers=[ScreeningAnswer(**item) for item in application.answers]
        if application.answers
        else None,
        profile_snapshot=ProfileSnapshotRead(**application.profile_snapshot)
        if application.profile_snapshot
        else None,
        created_at=application.created_at,
        updated_at=application.updated_at,
    )


@router.post(
    "/startups/{startup_id}/jobs",
    response_model=JobListingRead,
    status_code=status.HTTP_201_CREATED,
)
def create_listing(
    startup_id: int,
    payload: JobListingCreate,
    current_user: FounderDep,
    session: SessionDep,
) -> JobListingRead:
    startup = _owned_verified_startup(session, startup_id, current_user.id)
    listing = JobListing(startup_id=startup.id, **payload.model_dump())
    session.add(listing)
    session.commit()
    session.refresh(listing)
    return _listing_read(session, listing)


@router.get("/startups/{startup_id}/jobs", response_model=list[JobListingRead])
def list_founder_listings(
    startup_id: int,
    current_user: FounderDep,
    session: SessionDep,
) -> list[JobListingRead]:
    _owned_verified_startup(session, startup_id, current_user.id)
    listings = session.scalars(
        select(JobListing)
        .where(JobListing.startup_id == startup_id)
        .order_by(JobListing.created_at.desc(), JobListing.id.desc())
    ).all()
    return [_listing_read(session, listing) for listing in listings]


@router.get("/jobs", response_model=list[JobListingRead])
def browse_listings(
    current_user: TalentDep,
    session: SessionDep,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[JobListingRead]:
    listings = session.scalars(
        select(JobListing)
        .join(Startup, JobListing.startup_id == Startup.id)
        .where(JobListing.status == "open", Startup.is_verified.is_(True))
        .order_by(JobListing.created_at.desc(), JobListing.id.desc())
        .limit(limit)
        .offset(offset)
    ).all()
    return [_listing_read(session, listing) for listing in listings]


@router.patch("/jobs/{job_id}", response_model=JobListingRead)
def update_listing(
    job_id: int,
    payload: JobListingPatch,
    current_user: FounderDep,
    session: SessionDep,
) -> JobListingRead:
    listing = _owned_listing(session, job_id, current_user.id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(listing, field, value)
    session.commit()
    session.refresh(listing)
    return _listing_read(session, listing)


@router.delete("/jobs/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_listing(
    job_id: int, current_user: FounderDep, session: SessionDep
) -> Response:
    listing = _owned_listing(session, job_id, current_user.id)
    session.delete(listing)
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/jobs/{job_id}/save", status_code=status.HTTP_200_OK)
def save_listing(
    job_id: int, current_user: TalentDep, session: SessionDep
) -> dict[str, int | bool]:
    listing = session.scalar(
        select(JobListing)
        .join(Startup, Startup.id == JobListing.startup_id)
        .where(
            JobListing.id == job_id,
            Startup.is_verified.is_(True),
        )
    )
    if listing is None or listing.status != "open":
        raise HTTPException(status_code=404, detail="Open job listing not found")
    existing = session.scalar(
        select(JobSave).where(
            JobSave.job_id == job_id, JobSave.user_id == current_user.id
        )
    )
    if existing is None:
        session.add(JobSave(job_id=job_id, user_id=current_user.id))
        try:
            session.commit()
        except IntegrityError:
            session.rollback()
            existing = session.scalar(
                select(JobSave).where(
                    JobSave.job_id == job_id, JobSave.user_id == current_user.id
                )
            )
            if existing is None:
                raise
    return {"job_id": job_id, "saved": True}


@router.delete("/jobs/{job_id}/save", status_code=status.HTTP_204_NO_CONTENT)
def unsave_listing(
    job_id: int, current_user: TalentDep, session: SessionDep
) -> Response:
    saved = session.scalar(
        select(JobSave).where(
            JobSave.job_id == job_id, JobSave.user_id == current_user.id
        )
    )
    if saved is not None:
        session.delete(saved)
        session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/jobs/saved", response_model=list[JobListingRead])
def saved_listings(
    current_user: TalentDep, session: SessionDep
) -> list[JobListingRead]:
    listings = session.scalars(
        select(JobListing)
        .join(JobSave, JobSave.job_id == JobListing.id)
        .join(Startup, Startup.id == JobListing.startup_id)
        .where(JobSave.user_id == current_user.id, Startup.is_verified.is_(True))
        .order_by(JobSave.created_at.desc(), JobSave.id.desc())
    ).all()
    return [_listing_read(session, listing) for listing in listings]


@router.post(
    "/jobs/{job_id}/applications",
    response_model=TalentJobApplicationRead,
    status_code=status.HTTP_201_CREATED,
)
def apply_to_listing(
    job_id: int,
    payload: JobApplicationCreate,
    current_user: TalentDep,
    session: SessionDep,
) -> TalentJobApplicationRead:
    listing = session.scalar(
        select(JobListing)
        .join(Startup, Startup.id == JobListing.startup_id)
        .where(
            JobListing.id == job_id,
            JobListing.status == "open",
            Startup.is_verified.is_(True),
        )
    )
    if listing is None:
        raise HTTPException(
            status_code=409, detail="Job listing is closed or unavailable"
        )
    if payload.resume_optimization_id is not None:
        owned_resume = session.scalar(
            select(ResumeOptimization.id).where(
                ResumeOptimization.id == payload.resume_optimization_id,
                ResumeOptimization.user_id == current_user.id,
            )
        )
        if owned_resume is None:
            raise HTTPException(status_code=404, detail="Resume optimization not found")

    required_questions = list(listing.screening_questions or [])
    normalized_answers: list[dict[str, str]] | None = None
    if required_questions:
        provided_map = {
            item.question.strip(): item.answer.strip()
            for item in (payload.answers or [])
        }
        ordered_answers: list[dict[str, str]] = []
        for question in required_questions:
            answer_text = provided_map.get(question.strip(), "")
            if not answer_text or len(answer_text) > 2_000:
                raise HTTPException(
                    status_code=422,
                    detail=f"Missing or invalid answer for question: {question}",
                )
            ordered_answers.append({"question": question, "answer": answer_text})
        normalized_answers = ordered_answers
    elif payload.answers:
        normalized_answers = [
            {"question": item.question, "answer": item.answer}
            for item in payload.answers
        ]

    application = JobApplication(
        job_id=job_id,
        candidate_user_id=current_user.id,
        cover_letter=payload.cover_letter,
        phone=payload.phone,
        share_contact=payload.share_contact,
        resume_optimization_id=payload.resume_optimization_id,
        answers=normalized_answers,
        profile_snapshot=_build_profile_snapshot(session, current_user.id),
    )
    session.add(application)
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        duplicate = session.scalar(
            select(JobApplication.id).where(
                JobApplication.job_id == job_id,
                JobApplication.candidate_user_id == current_user.id,
            )
        )
        if duplicate is not None:
            raise HTTPException(
                status_code=409, detail="Already applied to this listing"
            ) from exc
        raise
    session.refresh(application)
    startup_name = session.scalar(
        select(Startup.name).where(Startup.id == listing.startup_id)
    )
    return _talent_application_read(
        session,
        application,
        listing,
        startup_name,
        current_user.email,
    )


@router.get("/jobs/applications/me", response_model=list[TalentJobApplicationRead])
def my_applications(
    current_user: TalentDep, session: SessionDep
) -> list[TalentJobApplicationRead]:
    rows = session.execute(
        select(JobApplication, JobListing, Startup)
        .join(JobListing, JobApplication.job_id == JobListing.id)
        .join(Startup, JobListing.startup_id == Startup.id)
        .where(JobApplication.candidate_user_id == current_user.id)
        .order_by(JobApplication.created_at.desc(), JobApplication.id.desc())
    ).all()
    return [
        _talent_application_read(
            session,
            application,
            listing,
            startup.name,
            current_user.email,
        )
        for application, listing, startup in rows
    ]


@router.patch(
    "/jobs/applications/{application_id}/withdraw",
    response_model=TalentJobApplicationRead,
)
def withdraw_application(
    application_id: int,
    current_user: TalentDep,
    session: SessionDep,
) -> TalentJobApplicationRead:
    row = session.execute(
        select(JobApplication, JobListing, Startup)
        .join(JobListing, JobApplication.job_id == JobListing.id)
        .join(Startup, JobListing.startup_id == Startup.id)
        .where(
            JobApplication.id == application_id,
            JobApplication.candidate_user_id == current_user.id,
        )
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Job application not found")
    application, listing, startup = row
    if application.status not in {"submitted", "reviewing", "shortlisted"}:
        raise HTTPException(
            status_code=409,
            detail="Application cannot be withdrawn at this stage",
        )
    application.status = "withdrawn"
    session.commit()
    session.refresh(application)
    return _talent_application_read(
        session,
        application,
        listing,
        startup.name,
        current_user.email,
    )


@router.get(
    "/startups/{startup_id}/job-applications",
    response_model=list[FounderJobApplicationRead],
)
def founder_applications(
    startup_id: int,
    current_user: FounderDep,
    session: SessionDep,
) -> list[FounderJobApplicationRead]:
    _owned_verified_startup(session, startup_id, current_user.id)
    rows = session.execute(
        select(JobApplication, User)
        .join(JobListing, JobApplication.job_id == JobListing.id)
        .join(User, User.id == JobApplication.candidate_user_id)
        .where(JobListing.startup_id == startup_id)
        .order_by(JobApplication.created_at.desc(), JobApplication.id.desc())
    ).all()
    return [
        _founder_application_read(session, application, candidate)
        for application, candidate in rows
    ]


@router.patch(
    "/job-applications/{application_id}", response_model=FounderJobApplicationRead
)
def update_application_status(
    application_id: int,
    payload: JobApplicationStatusUpdate,
    current_user: FounderDep,
    session: SessionDep,
) -> FounderJobApplicationRead:
    row = session.execute(
        select(JobApplication, User, Startup)
        .join(User, User.id == JobApplication.candidate_user_id)
        .join(JobListing, JobListing.id == JobApplication.job_id)
        .join(Startup, Startup.id == JobListing.startup_id)
        .join(FounderProfile, FounderProfile.id == Startup.founder_profile_id)
        .where(
            JobApplication.id == application_id,
            FounderProfile.user_id == current_user.id,
            Startup.is_verified.is_(True),
        )
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Job application not found")
    application, candidate, _startup = row
    application.status = payload.status
    session.commit()
    session.refresh(application)
    return _founder_application_read(session, application, candidate)
