"""Authenticated account maintenance routes (FR-22, FR-23, NFR-4, NFR-5)."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.account_schemas import PasswordChangeWrite, UserProfileUpdate, UserRead
from app.database import get_db
from app.dependencies import get_current_user
from app.models import User
from app.rate_limiter import AUTH_LIMIT, limiter
from app.security import hash_password, verify_password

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
