"""Authenticated account maintenance routes (FR-22, FR-23, NFR-4, NFR-5)."""

from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.account_schemas import (
    OnboardingEventRequest,
    PasswordChangeWrite,
    UserProfileUpdate,
    UserRead,
    VerificationStatusRead,
)
from app.database import get_db
from app.dependencies import get_current_user
from app.feature_models import ProfileVerification, VerificationAppeal
from app.models import User
from app.rate_limiter import AUTH_LIMIT, limiter
from app.security import hash_password, verify_password
from app.services.user_photo import (
    ALLOWED_CONTENT_TYPES,
    MAX_PHOTO_BYTES,
    PhotoFileError,
    delete_user_photo,
    media_type_for_relative_path,
    read_user_photo,
    store_user_photo,
)

router = APIRouter(prefix="/api/v1/users/me", tags=["account"])
CurrentUser = Annotated[User, Depends(get_current_user)]
SessionDep = Annotated[Session, Depends(get_db)]


@router.patch("", response_model=UserRead)
def update_current_user(
    payload: UserProfileUpdate,
    current_user: CurrentUser,
    session: SessionDep,
) -> User:
    current_user.full_name = payload.full_name
    session.commit()
    session.refresh(current_user)
    return current_user


@router.post("/password", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def change_password(
    payload: PasswordChangeWrite,
    request: Request,
    response: Response,
    current_user: CurrentUser,
    session: SessionDep,
) -> Response:
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    current_user.hashed_password = hash_password(payload.new_password)
    current_user.token_version += 1
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


async def _read_bounded_photo_body(request: Request) -> bytes:
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > MAX_PHOTO_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Profile photo exceeds the 2 MB upload limit",
            )
        content.extend(chunk)
    return bytes(content)


@router.post(
    "/photo",
    response_model=UserRead,
    status_code=status.HTTP_200_OK,
    description="Upload a JPG, PNG, or WebP profile photo (up to 2 MB) as the raw request body.",
)
async def upload_profile_photo(
    request: Request,
    current_user: CurrentUser,
    session: SessionDep,
) -> User:
    content_type = (
        request.headers.get("content-type", "")
        .split(";", maxsplit=1)[0]
        .strip()
        .casefold()
    )
    if content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only JPG, PNG, and WebP images are supported",
        )

    content = await _read_bounded_photo_body(request)
    if not content:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Uploaded photo file is empty",
        )

    try:
        new_path = store_user_photo(
            current_user.id,
            content,
            previous_path=current_user.photo_path,
        )
    except PhotoFileError as exc:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=str(exc),
        ) from exc

    current_user.photo_path = new_path
    session.commit()
    session.refresh(current_user)
    return current_user


@router.get("/photo")
def get_profile_photo(current_user: CurrentUser) -> Response:
    if not current_user.photo_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile photo not found",
        )
    content = read_user_photo(current_user.photo_path)
    if content is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile photo not found",
        )
    return Response(
        content=content,
        media_type=media_type_for_relative_path(current_user.photo_path),
        headers={"Cache-Control": "private, max-age=300"},
    )


@router.delete("/photo", status_code=status.HTTP_204_NO_CONTENT)
def remove_profile_photo(
    current_user: CurrentUser,
    session: SessionDep,
) -> Response:
    if current_user.photo_path:
        delete_user_photo(current_user.photo_path)
        current_user.photo_path = None
        session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/verification-status", response_model=VerificationStatusRead)
def get_my_verification_status(
    current_user: CurrentUser,
    session: SessionDep,
) -> VerificationStatusRead:
    verification = session.scalar(
        select(ProfileVerification).where(ProfileVerification.user_id == current_user.id)
    )
    if verification is None:
        return VerificationStatusRead(status=None, reason=None, can_appeal=False)

    appeal_exists = (
        session.scalar(
            select(VerificationAppeal.id).where(
                VerificationAppeal.verification_id == verification.id
            )
        )
        is not None
    )
    can_appeal = verification.status == "auto_rejected" and not appeal_exists
    return VerificationStatusRead(
        status=verification.status,
        reason=verification.reason,
        can_appeal=can_appeal,
    )


@router.post("/onboarding", response_model=UserRead)
def record_onboarding_event(
    payload: OnboardingEventRequest,
    current_user: CurrentUser,
    session: SessionDep,
) -> User:
    now = datetime.now(UTC)
    changed = False
    if payload.event == "seen":
        if current_user.onboarding_seen_at is None:
            current_user.onboarding_seen_at = now
            changed = True
    elif payload.event in ("tour_completed", "tour_dismissed"):
        if current_user.onboarding_seen_at is None:
            current_user.onboarding_seen_at = now
            changed = True
        if current_user.tour_completed_at is None:
            current_user.tour_completed_at = now
            changed = True
    if changed:
        session.commit()
        session.refresh(current_user)
    return current_user


@router.post("/onboarding/reset", response_model=UserRead)
def reset_onboarding_tour(
    current_user: CurrentUser,
    session: SessionDep,
) -> User:
    if current_user.tour_completed_at is not None:
        current_user.tour_completed_at = None
        session.commit()
        session.refresh(current_user)
    return current_user
