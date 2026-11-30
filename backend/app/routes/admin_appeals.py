"""Admin-only list and final decision routes for profile appeals (FR-21, FR-26)."""

from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.admin_appeal_schemas import AdminAppealDecisionWrite, AdminAppealListItem
from app.database import get_db
from app.dependencies import require_roles
from app.feature_models import (
    ProfileVerification,
    VerificationAppeal,
    VerificationDecision,
)
from app.models import User

router = APIRouter(prefix="/api/v1/admin/appeals", tags=["admin appeals"])
SessionDep = Annotated[Session, Depends(get_db)]
AdminUser = Annotated[User, Depends(require_roles("admin"))]
AppealStatus = Literal["pending", "approved", "rejected"]


@router.get("", response_model=list[AdminAppealListItem])
def list_appeals(
    _: AdminUser,
    session: SessionDep,
    # FastAPI reads Query metadata from this parameter default.
    status_filter: AppealStatus = Query(default="pending", alias="status"),  # noqa: B008
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[AdminAppealListItem]:
    rows = session.execute(
        select(VerificationAppeal, ProfileVerification, User.role)
        .join(
            ProfileVerification,
            ProfileVerification.id == VerificationAppeal.verification_id,
        )
        .join(User, User.id == ProfileVerification.user_id)
        .where(VerificationAppeal.status == status_filter)
        .order_by(VerificationAppeal.created_at, VerificationAppeal.id)
        .offset(offset)
        .limit(limit)
    ).all()
    return [_appeal_item(row) for row in rows]


@router.post(
    "/{appeal_id}/decision",
    response_model=AdminAppealListItem,
)
def decide_appeal(
    appeal_id: int,
    payload: AdminAppealDecisionWrite,
    reviewer: AdminUser,
    session: SessionDep,
) -> AdminAppealListItem:
    appeal = session.scalar(
        select(VerificationAppeal)
        .where(VerificationAppeal.id == appeal_id)
        .with_for_update()
    )
    if appeal is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Appeal not found"
        )
    if appeal.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This appeal already has a final decision",
        )

    verification = session.get(ProfileVerification, appeal.verification_id)
    if verification is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Verification case not found",
        )
    if verification.status != "appeal_pending":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This verification case is no longer awaiting an appeal decision",
        )

    now = datetime.now(UTC).replace(tzinfo=None)
    appeal.status = payload.decision
    appeal.decision_reason = payload.notes
    appeal.reviewed_by = reviewer.id
    appeal.reviewed_at = now
    verification.status = "verified" if payload.decision == "approved" else "rejected"
    verification.reason = payload.notes
    session.add(
        VerificationDecision(
            verification_id=verification.id,
            reviewer_user_id=reviewer.id,
            decision=verification.status,
            reason=payload.notes,
            score=verification.score,
            band=verification.band,
            signals=verification.signals,
            threshold_version=verification.threshold_version,
            created_at=now,
        )
    )
    session.commit()
    session.refresh(appeal)
    user_role = session.scalar(select(User.role).where(User.id == verification.user_id))
    return _appeal_item((appeal, verification, user_role or "unknown"))


def _appeal_item(row) -> AdminAppealListItem:
    appeal, verification, user_role = row
    return AdminAppealListItem(
        appeal_id=appeal.id,
        verification_id=verification.id,
        user_id=verification.user_id,
        user_role=user_role,
        reason=appeal.reason,
        added_evidence=appeal.added_evidence,
        status=appeal.status,
        decision_reason=appeal.decision_reason,
        created_at=appeal.created_at,
        reviewed_by=appeal.reviewed_by,
        reviewed_at=appeal.reviewed_at,
    )
