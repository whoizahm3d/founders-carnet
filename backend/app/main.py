import logging
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request, Response, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi.errors import RateLimitExceeded
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.account_schemas import PasswordChangeWrite
from app.config import get_settings
from app.database import get_db
from app.dependencies import get_current_user, require_roles
from app.feature_models import (
    ProfileVerification,
    VerificationAppeal,
    VerificationDecision,
)
from app.models import ConsentRecord, User
from app.rate_limiter import AUTH_LIMIT, configure_rate_limiter_storage, limiter
from app.routes.accounts import router as accounts_router
from app.routes.admin_appeals import router as admin_appeals_router
from app.routes.admin_verification import router as admin_verification_router
from app.routes.compliance import router as compliance_router
from app.routes.contact import router as contact_router
from app.routes.dashboard import router as dashboard_router
from app.routes.email_verification import (
    issue_and_send_verification,
)
from app.routes.email_verification import (
    router as email_verification_router,
)
from app.routes.founders import router as founders_router
from app.routes.guides import router as guides_router
from app.routes.intelligence import router as intelligence_router
from app.routes.jobs import router as jobs_router
from app.routes.market_research import router as market_research_router
from app.routes.oauth import router as oauth_router
from app.routes.password_reset import router as password_reset_router
from app.routes.resumes import router as resumes_router
from app.routes.startup_verification import router as startup_verification_router
from app.routes.verification import router as verification_router
from app.schemas import (
    AccountRestoreRequest,
    AuthSessionResponse,
    ConsentStatusRead,
    DeletionRequestRead,
    TokenResponse,
    UserLoginRequest,
    UserRead,
    UserRegisterRequest,
    UserRole,
)
from app.security import (
    create_access_token,
    create_restore_token,
    decode_restore_token,
    hash_password,
    verify_password,
)
from app.services.feature_ai import clear_feature_clients, warm_feature_encoder
from app.services.llm_cache import clear_structured_response_cache
from app.services.matching import clear_matching_embedding_caches
from app.services.wiring import close_compliance_answer_service
from app.verification_schemas import AdminStatsRead


@asynccontextmanager
async def lifespan(application: FastAPI):
    try:
        configure_rate_limiter_storage()
        application.state.embedding_encoder = warm_feature_encoder()
        yield
    finally:
        close_compliance_answer_service()
        clear_matching_embedding_caches()
        clear_feature_clients()


app = FastAPI(title="Founders Carnet API", lifespan=lifespan)
app.state.limiter = limiter
_cors_origins = [origin.strip() for origin in get_settings().cors_allowed_origins.split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(compliance_router)
app.include_router(contact_router)
app.include_router(accounts_router)
app.include_router(admin_appeals_router)
app.include_router(dashboard_router)
app.include_router(admin_verification_router)
app.include_router(founders_router)
app.include_router(guides_router)
app.include_router(intelligence_router)
app.include_router(jobs_router)
app.include_router(market_research_router)
app.include_router(oauth_router)
app.include_router(password_reset_router)
app.include_router(email_verification_router)
app.include_router(resumes_router)
app.include_router(startup_verification_router)
app.include_router(verification_router)

logger = logging.getLogger(__name__)


@app.exception_handler(RateLimitExceeded)
async def sanitized_rate_limit_error(_: Request, __: RateLimitExceeded) -> JSONResponse:
    return JSONResponse(status_code=429, content={"detail": "Rate limit exceeded"})


@app.exception_handler(RequestValidationError)
async def sanitized_validation_error(
    _: Request,
    exc: RequestValidationError,
) -> JSONResponse:
    """Never echo request values such as passwords in validation responses (NFR-4)."""
    errors = [
        {
            "loc": error.get("loc"),
            "msg": error.get("msg"),
            "type": error.get("type"),
        }
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, content={"detail": errors}
    )


@app.exception_handler(Exception)
async def sanitized_internal_error(request: Request, exc: Exception) -> JSONResponse:
    logger.exception("Unhandled API error on %s %s", request.method, request.url.path, exc_info=exc)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


REGISTRATION_CONSENT_TYPE = "non_essential_processing"
REGISTRATION_CONSENT_VERSION = "registration-v1"
PUBLIC_ROLES = ("founder", "talent", "mentor", "investor")


def _require_consent(accepted: bool) -> None:
    if not accepted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Consent is required before registration",
        )


def _record_consent(db: Session, user_id: int, source: str) -> ConsentRecord:
    record = ConsentRecord(
        user_id=user_id,
        consent_type=REGISTRATION_CONSENT_TYPE,
        consent_version=REGISTRATION_CONSENT_VERSION,
        source=source,
    )
    db.add(record)
    return record


def _account_deletion_deadline(user: User) -> datetime | None:
    if user.deleted_at is None:
        return None
    grace_days = get_settings().account_deletion_grace_days
    return user.deletion_scheduled_for or (user.deleted_at + timedelta(days=grace_days))


def raise_if_soft_deleted(user: User, *, expired_status: int = status.HTTP_401_UNAUTHORIZED) -> None:
    if user.deleted_at is None:
        return
    scheduled_for = _account_deletion_deadline(user)
    now = datetime.utcnow()
    if scheduled_for is not None and now >= scheduled_for:
        raise HTTPException(
            status_code=expired_status,
            detail="Account deletion grace period has expired",
        )
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail={
            "code": "account_pending_deletion",
            "message": "This account is scheduled for permanent deletion.",
            "deletion_scheduled_for": scheduled_for.isoformat() if scheduled_for else None,
            "restore_token": create_restore_token(
                subject=str(user.id), token_version=user.token_version
            ),
        },
    )


@app.post("/api/v1/auth/register/{role}", response_model=UserRead, status_code=status.HTTP_201_CREATED)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def register_user(role: UserRole, payload: UserRegisterRequest, request: Request, db: Session = Depends(get_db)) -> User:
    """Register a public role with explicit consent; admin is never public.

    FR-17, FR-22, FR-23, NFR-4, NFR-5, NFR-8, NFR-9.
    """
    _require_consent(payload.consent_accepted)
    normalized_email = payload.email.lower()
    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing is not None:
        if existing.deleted_at is not None:
            scheduled_for = _account_deletion_deadline(existing)
            if scheduled_for is not None and datetime.utcnow() < scheduled_for:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail={
                        "code": "account_pending_deletion",
                        "message": "An account with this email is scheduled for deletion. Sign in to restore it.",
                        "deletion_scheduled_for": scheduled_for.isoformat(),
                    },
                )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "account_exists",
                "role": existing.role,
                "message": f"An account with this email already exists as {existing.role}.",
            },
        )

    user = User(
        email=normalized_email,
        full_name=payload.full_name.strip(),
        hashed_password=hash_password(payload.password),
        role=role,
        is_active=True,
    )
    db.add(user)
    db.flush()
    _record_consent(db, user.id, "password_registration")
    db.commit()
    db.refresh(user)
    issue_and_send_verification(db, user)
    return user


@app.post("/api/v1/auth/login", response_model=TokenResponse)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def login_user(payload: UserLoginRequest, request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    """Sign in and issue a JWT for role-scoped access.

    FR-23, NFR-4, NFR-5.
    """
    normalized_email = payload.email.lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials"
        )
    raise_if_soft_deleted(user, expired_status=status.HTTP_401_UNAUTHORIZED)
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials"
        )

    token = create_access_token(
        subject=str(user.id),
        role=user.role,
        token_version=user.token_version,
    )
    return TokenResponse(access_token=token)


@app.post("/api/v1/auth/restore", response_model=AuthSessionResponse)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def restore_account(
    payload: AccountRestoreRequest, request: Request, db: Session = Depends(get_db)
) -> AuthSessionResponse:
    """Restore a soft-deleted account within its grace period and sign in."""
    del request
    user: User | None = None
    if payload.restore_token:
        token_payload = decode_restore_token(payload.restore_token)
        try:
            user_id = int(str(token_payload.get("sub")))
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid restore token"
            ) from exc
        user = db.get(User, user_id)
        if user is None or token_payload.get("ver") != user.token_version:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid restore token"
            )
    elif payload.email and payload.password:
        user = db.query(User).filter(User.email == payload.email.lower()).first()
        if user is None or not verify_password(payload.password, user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials"
            )
    else:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide restore_token or email and password",
        )

    if user.deleted_at is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Account is not scheduled for deletion",
        )

    scheduled_for = _account_deletion_deadline(user)
    if scheduled_for is not None and datetime.utcnow() >= scheduled_for:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account deletion grace period has expired",
        )

    user.deleted_at = None
    user.deletion_requested_at = None
    user.deletion_scheduled_for = None
    user.is_active = True
    user.token_version += 1
    db.commit()
    db.refresh(user)

    token = create_access_token(
        subject=str(user.id),
        role=user.role,
        token_version=user.token_version,
    )
    return AuthSessionResponse(access_token=token, user=user)


@app.post("/api/v1/auth/change-password", response_model=TokenResponse)
@limiter.limit(AUTH_LIMIT, error_message="Rate limit exceeded")
def change_auth_password(
    payload: PasswordChangeWrite,
    request: Request,
    response: Response,
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> TokenResponse:
    """Verify current password, update hash, invalidate prior tokens, and return a fresh token."""
    del request, response
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect",
        )

    current_user.hashed_password = hash_password(payload.new_password)
    current_user.token_version += 1
    db.commit()
    db.refresh(current_user)

    token = create_access_token(
        subject=str(current_user.id),
        role=current_user.role,
        token_version=current_user.token_version,
    )
    return TokenResponse(access_token=token)


@app.post("/api/v1/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout_user(
    current_user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    """Invalidate every token issued before this logout (FR-23, NFR-5)."""
    db.execute(
        update(User)
        .where(User.id == current_user.id)
        .values(token_version=User.token_version + 1)
    )
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.post("/api/v1/users/me/consent/withdraw", response_model=ConsentStatusRead)
def withdraw_consent(
    current_user: User = Depends(require_roles(*PUBLIC_ROLES)),
    db: Session = Depends(get_db),
) -> ConsentStatusRead:
    """Withdraw non-essential processing consent and preserve the audit record (FR-27, NFR-9)."""
    record = (
        db.query(ConsentRecord)
        .filter(
            ConsentRecord.user_id == current_user.id,
            ConsentRecord.consent_type == REGISTRATION_CONSENT_TYPE,
        )
        .first()
    )
    if record is None:
        record = ConsentRecord(
            user_id=current_user.id,
            consent_type=REGISTRATION_CONSENT_TYPE,
            consent_version=REGISTRATION_CONSENT_VERSION,
            source="backfill",
            withdrawn_at=datetime.utcnow(),
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        return ConsentStatusRead(
            consent_type=record.consent_type,
            consent_version=record.consent_version,
            withdrawn=True,
            withdrawn_at=record.withdrawn_at,
        )
    if record.withdrawn_at is None:
        record.withdrawn_at = datetime.utcnow()
        db.commit()
        db.refresh(record)
    return ConsentStatusRead(
        consent_type=record.consent_type,
        consent_version=record.consent_version,
        withdrawn=record.withdrawn_at is not None,
        withdrawn_at=record.withdrawn_at,
    )


@app.post(
    "/api/v1/users/me/deletion-request",
    response_model=DeletionRequestRead,
    status_code=status.HTTP_202_ACCEPTED,
)
def request_account_deletion(
    current_user: User = Depends(require_roles(*PUBLIC_ROLES)),
    db: Session = Depends(get_db),
) -> DeletionRequestRead:
    """Soft-delete the account now and schedule permanent purge after the grace window (FR-27, NFR-11)."""
    grace_days = get_settings().account_deletion_grace_days
    requested_at = datetime.utcnow()
    scheduled_for = requested_at + timedelta(days=grace_days)
    clear_structured_response_cache(current_user.id)
    current_user.deleted_at = requested_at
    current_user.deletion_requested_at = requested_at
    current_user.deletion_scheduled_for = scheduled_for
    current_user.is_active = False
    current_user.token_version += 1
    db.commit()
    return DeletionRequestRead(
        requested_at=requested_at,
        deletion_scheduled_for=scheduled_for,
        account_disabled=True,
    )


@app.get("/api/v1/users/me", response_model=UserRead)
def read_current_user(current_user: Annotated[User, Depends(get_current_user)]) -> User:
    """Return the current authenticated user's profile.

    NFR-5: protected endpoints require a valid token and caller role.
    """
    return current_user


@app.get("/api/v1/admin/stats", response_model=AdminStatsRead)
def admin_stats(
    current_user: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> AdminStatsRead:
    """Return live account and review counts for the admin console (FR-26)."""
    del current_user
    user_counts = db.execute(
        select(User.role, func.count(User.id))
        .where(User.deleted_at.is_(None))
        .group_by(User.role)
    ).all()
    pending_queue = db.scalar(
        select(func.count(ProfileVerification.id)).where(
            ProfileVerification.status.in_(("pending_review", "appeal_pending"))
        )
    ) or 0
    pending_appeals = db.scalar(
        select(func.count(VerificationAppeal.id)).where(VerificationAppeal.status == "pending")
    ) or 0
    seven_days_ago = datetime.now(UTC).replace(tzinfo=None) - timedelta(days=7)
    recent_decisions = db.scalar(
        select(func.count(VerificationDecision.id)).where(VerificationDecision.created_at >= seven_days_ago)
    ) or 0
    return AdminStatsRead(
        users_by_role={role: count for role, count in user_counts},
        pending_verification_queue=pending_queue,
        pending_appeals=pending_appeals,
        decisions_last_7_days=recent_decisions,
    )


@app.get("/")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
