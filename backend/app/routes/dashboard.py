"""Role-specific match lists for dashboards (FR-7, FR-10, FR-13, NFR-6)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.dashboard_schemas import (
    InvestorFounderMatch,
    InvestorFoundersRead,
    MentorMatchItem,
    MentorRequestsRead,
    TalentMatch,
    TalentMatchesRead,
    TalentOpenRole,
)
from app.dependencies import ensure_processing_consent, require_roles
from app.feature_models import (
    JobListing,
    MatchRecord,
    ProfileVerification,
    ReadinessAssessment,
)
from app.models import ConsentRecord, FounderProfile, Startup, User
from app.database import get_db

router = APIRouter(prefix="/api/v1", tags=["dashboard reads"])
SessionDep = Annotated[Session, Depends(get_db)]
MentorUser = Annotated[User, Depends(require_roles("mentor"))]
InvestorUser = Annotated[User, Depends(require_roles("investor"))]
TalentUser = Annotated[User, Depends(require_roles("talent"))]


@router.get("/mentors/me/requests", response_model=MentorRequestsRead)
def read_mentor_requests(
    user: MentorUser,
    session: SessionDep,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> MentorRequestsRead:
    ensure_processing_consent(session, user.id)
    if not _is_verified(session, user.id):
        return MentorRequestsRead(incoming_requests=[], active_mentees=[])

    base = (
        select(MatchRecord, Startup, FounderProfile, User)
        .join(Startup, Startup.id == MatchRecord.startup_id)
        .join(FounderProfile, FounderProfile.id == Startup.founder_profile_id)
        .join(User, User.id == FounderProfile.user_id)
        .where(
            MatchRecord.candidate_user_id == user.id,
            User.is_active.is_(True),
        )
    )
    incoming_rows = session.execute(
        base.where(
            MatchRecord.request_status == "pending",
            MatchRecord.requester_user_id == FounderProfile.user_id,
        )
        .order_by(MatchRecord.score.desc(), MatchRecord.id)
        .offset(offset)
        .limit(limit)
    ).all()
    active_rows = session.execute(
        base.where(
            MatchRecord.request_status == "accepted",
            MatchRecord.founder_accepted.is_(True),
            MatchRecord.candidate_accepted.is_(True),
        )
        .order_by(MatchRecord.score.desc(), MatchRecord.id)
        .offset(offset)
        .limit(limit)
    ).all()
    return MentorRequestsRead(
        incoming_requests=[_mentor_item(row) for row in incoming_rows],
        active_mentees=[_mentor_item(row) for row in active_rows],
    )


@router.get("/investors/me/founders", response_model=InvestorFoundersRead)
def read_investor_founders(
    user: InvestorUser,
    session: SessionDep,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> InvestorFoundersRead:
    ensure_processing_consent(session, user.id)
    if not _is_verified(session, user.id):
        return InvestorFoundersRead(founders=[], inbound_requests=[])

    readiness_exists = exists(
        select(ReadinessAssessment.id).where(
            ReadinessAssessment.startup_id == Startup.id
        )
    )
    founder_consent_exists = exists(
        select(ConsentRecord.id).where(
            ConsentRecord.user_id == FounderProfile.user_id,
            ConsentRecord.consent_type == "non_essential_processing",
            ConsentRecord.withdrawn_at.is_(None),
        )
    )
    base = (
        select(MatchRecord, Startup, FounderProfile, User)
        .join(Startup, Startup.id == MatchRecord.startup_id)
        .join(FounderProfile, FounderProfile.id == Startup.founder_profile_id)
        .join(User, User.id == FounderProfile.user_id)
        .where(
            MatchRecord.candidate_user_id == user.id,
            Startup.is_verified.is_(True),
            readiness_exists,
            User.is_active.is_(True),
            founder_consent_exists,
        )
    )
    inbound_rows = session.execute(
        base.where(
            MatchRecord.request_status == "pending",
            MatchRecord.requester_user_id == FounderProfile.user_id,
        )
        .order_by(MatchRecord.score.desc(), MatchRecord.id)
        .offset(offset)
        .limit(limit)
    ).all()
    founder_rows = session.execute(
        base.where(
            ~(
                (MatchRecord.request_status == "pending")
                & (MatchRecord.requester_user_id == FounderProfile.user_id)
            )
        )
        .order_by(MatchRecord.score.desc(), MatchRecord.id)
        .offset(offset)
        .limit(limit)
    ).all()
    return InvestorFoundersRead(
        founders=[_investor_item(row) for row in founder_rows],
        inbound_requests=[_investor_item(row) for row in inbound_rows],
    )


@router.get("/talent/me/matches", response_model=TalentMatchesRead)
def read_talent_matches(
    user: TalentUser,
    session: SessionDep,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> TalentMatchesRead:
    ensure_processing_consent(session, user.id)
    rows = session.execute(
        select(MatchRecord, Startup, FounderProfile, User)
        .join(Startup, Startup.id == MatchRecord.startup_id)
        .join(FounderProfile, FounderProfile.id == Startup.founder_profile_id)
        .join(User, User.id == FounderProfile.user_id)
        .where(
            MatchRecord.candidate_user_id == user.id,
            User.is_active.is_(True),
        )
        .order_by(MatchRecord.score.desc(), MatchRecord.id)
        .offset(offset)
        .limit(limit)
    ).all()
    startup_ids = [startup.id for _, startup, _, _ in rows]
    open_roles_by_startup: dict[int, list[TalentOpenRole]] = {
        startup_id: [] for startup_id in startup_ids
    }
    if startup_ids:
        role_rows = session.scalars(
            select(JobListing)
            .where(
                JobListing.startup_id.in_(startup_ids),
                JobListing.status == "open",
            )
            .order_by(JobListing.created_at.desc(), JobListing.id)
        ).all()
        for role in role_rows:
            open_roles_by_startup[role.startup_id].append(
                TalentOpenRole(
                    job_id=role.id,
                    title=role.title,
                    employment_type=role.employment_type,
                    location=role.location,
                    is_remote=role.is_remote,
                )
            )

    matches = []
    for record, startup, _founder_profile, founder in rows:
        mutual = _mutual_acceptance(record)
        matches.append(
            TalentMatch(
                match_id=record.id,
                startup_id=startup.id,
                startup_name=startup.name,
                sector=startup.sector,
                stage=startup.stage,
                location=startup.location,
                profile_similarity=record.similarity,
                request_status=record.request_status,
                mutual_acceptance=mutual,
                contact_email=founder.email if mutual else None,
                open_roles=open_roles_by_startup[startup.id],
            )
        )
    return TalentMatchesRead(matches=matches)


def _is_verified(session: Session, user_id: int) -> bool:
    return (
        session.scalar(
            select(ProfileVerification.status).where(
                ProfileVerification.user_id == user_id
            )
        )
        in {"auto_verified", "verified"}
    )


def _mutual_acceptance(record: MatchRecord) -> bool:
    return (
        record.request_status == "accepted"
        and record.founder_accepted
        and record.candidate_accepted
    )


def _mentor_item(row) -> MentorMatchItem:
    record, startup, _founder_profile, founder = row
    mutual = _mutual_acceptance(record)
    return MentorMatchItem(
        match_id=record.id,
        startup_id=startup.id,
        startup_name=startup.name,
        founder_user_id=founder.id,
        founder_name=founder.full_name,
        profile_similarity=record.similarity,
        request_status=record.request_status,
        mutual_acceptance=mutual,
        contact_email=founder.email if mutual else None,
    )


def _investor_item(row) -> InvestorFounderMatch:
    record, startup, _founder_profile, founder = row
    mutual = _mutual_acceptance(record)
    return InvestorFounderMatch(
        match_id=record.id,
        founder_user_id=founder.id,
        founder_name=founder.full_name,
        startup_id=startup.id,
        startup_name=startup.name,
        sector=startup.sector,
        stage=startup.stage,
        location=startup.location,
        profile_similarity=record.similarity,
        request_status=record.request_status,
        mutual_acceptance=mutual,
        contact_email=founder.email if mutual else None,
    )
