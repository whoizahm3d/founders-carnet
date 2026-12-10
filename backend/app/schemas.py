import unicodedata
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    field_validator,
    model_validator,
)

UserRole = Literal["founder", "talent", "mentor", "investor"]
WorkMode = Literal["onsite", "hybrid", "remote"]

PERSON_NAME_ERROR = "Enter a name using letters only."


def validate_person_name(value: str) -> str:
    """Validate a person name: Unicode letters, spaces, hyphen, apostrophe, dot; 2 to 100 chars."""
    normalized = value.strip()
    if len(normalized) < 2 or len(normalized) > 100:
        raise ValueError(PERSON_NAME_ERROR)

    has_letter = False
    for ch in normalized:
        if unicodedata.category(ch).startswith("L"):
            has_letter = True
        elif ch.isspace() or ch in {"-", "'", "."}:
            continue
        else:
            raise ValueError(PERSON_NAME_ERROR)

    if not has_letter:
        raise ValueError(PERSON_NAME_ERROR)
    return normalized


class UserRegisterRequest(BaseModel):
    model_config = ConfigDict(hide_input_in_errors=True)

    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=255)
    consent_accepted: bool

    @field_validator("full_name")
    @classmethod
    def check_full_name(cls, value: str) -> str:
        return validate_person_name(value)


class LinkedInSignInRequest(BaseModel):
    model_config = ConfigDict(hide_input_in_errors=True)

    authorization_code: str = Field(min_length=1, max_length=512)
    consent_accepted: bool


class UserLoginRequest(BaseModel):
    model_config = ConfigDict(hide_input_in_errors=True)

    email: EmailStr
    password: str


class AccountRestoreRequest(BaseModel):
    model_config = ConfigDict(hide_input_in_errors=True)

    email: EmailStr | None = None
    password: str | None = None
    restore_token: str | None = None


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str
    role: str
    email_verified: bool = False
    has_photo: bool = False
    photo_url: str | None = None
    onboarding_seen_at: datetime | None = None
    tour_completed_at: datetime | None = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class AuthSessionResponse(TokenResponse):
    user: UserRead


class ConsentStatusRead(BaseModel):
    consent_type: str
    consent_version: str
    withdrawn: bool
    withdrawn_at: datetime | None


class DeletionRequestRead(BaseModel):
    requested_at: datetime
    deletion_scheduled_for: datetime
    account_disabled: bool


class FounderProfileWrite(BaseModel):
    bio: str | None = Field(default=None, max_length=2000)
    location: str | None = Field(default=None, max_length=255)
    consent_accepted: bool


class FounderProfileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    bio: str | None
    location: str | None
    consent_version: str
    consented_at: datetime


class StartupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    description: str = Field(min_length=1, max_length=5000)
    problem: str | None = Field(default=None, max_length=2000)
    target_users: str | None = Field(default=None, max_length=2000)
    solution: str | None = Field(default=None, max_length=2000)
    market: str | None = Field(default=None, max_length=2000)
    competitors: str | None = Field(default=None, max_length=2000)
    sector: str = Field(min_length=1, max_length=100)
    stage: Literal["idea", "mvp", "growth", "scaling"]
    location: str = Field(min_length=1, max_length=255)
    business_model: str = Field(min_length=1, max_length=255)
    traction_summary: str = Field(min_length=1, max_length=5000)
    team_summary: str | None = Field(default=None, max_length=2000)
    growth_plan: str | None = Field(default=None, max_length=2000)
    customer_count: int = Field(default=0, ge=0)
    monthly_revenue: Decimal | None = Field(default=None, ge=0)
    investors_approached: int | None = Field(default=None, ge=0)
    funding_raised: Decimal | None = Field(default=None, ge=0)
    skills: list[str] = Field(default_factory=list, max_length=50)
    funding_need_min: Decimal | None = Field(default=None, ge=0)
    funding_need_max: Decimal | None = Field(default=None, ge=0)
    team_size: int = Field(default=1, ge=1, le=200)
    is_registered: bool = False
    offered_salary_min: Decimal | None = Field(default=None, ge=0)
    offered_salary_max: Decimal | None = Field(default=None, ge=0)
    work_mode: WorkMode | None = None

    @model_validator(mode="after")
    def validate_offered_salary_range(self) -> "StartupCreate":
        if (
            self.offered_salary_min is not None
            and self.offered_salary_max is not None
            and self.offered_salary_min > self.offered_salary_max
        ):
            raise ValueError("offered_salary_max must be at least offered_salary_min")
        return self


class StartupUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    description: str | None = Field(default=None, min_length=1, max_length=5000)
    problem: str | None = Field(default=None, max_length=2000)
    target_users: str | None = Field(default=None, max_length=2000)
    solution: str | None = Field(default=None, max_length=2000)
    market: str | None = Field(default=None, max_length=2000)
    competitors: str | None = Field(default=None, max_length=2000)
    sector: str | None = Field(default=None, min_length=1, max_length=100)
    stage: Literal["idea", "mvp", "growth", "scaling"] | None = None
    location: str | None = Field(default=None, min_length=1, max_length=255)
    business_model: str | None = Field(default=None, min_length=1, max_length=255)
    traction_summary: str | None = Field(default=None, min_length=1, max_length=5000)
    team_summary: str | None = Field(default=None, max_length=2000)
    growth_plan: str | None = Field(default=None, max_length=2000)
    customer_count: int | None = Field(default=None, ge=0)
    monthly_revenue: Decimal | None = Field(default=None, ge=0)
    investors_approached: int | None = Field(default=None, ge=0)
    funding_raised: Decimal | None = Field(default=None, ge=0)
    skills: list[str] | None = Field(default=None, max_length=50)
    funding_need_min: Decimal | None = Field(default=None, ge=0)
    funding_need_max: Decimal | None = Field(default=None, ge=0)
    team_size: int | None = Field(default=None, ge=1, le=200)
    is_registered: bool | None = None
    offered_salary_min: Decimal | None = Field(default=None, ge=0)
    offered_salary_max: Decimal | None = Field(default=None, ge=0)
    work_mode: WorkMode | None = None

    @model_validator(mode="after")
    def validate_offered_salary_range(self) -> "StartupUpdate":
        if (
            self.offered_salary_min is not None
            and self.offered_salary_max is not None
            and self.offered_salary_min > self.offered_salary_max
        ):
            raise ValueError("offered_salary_max must be at least offered_salary_min")
        return self


class StartupRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str
    problem: str | None
    target_users: str | None
    solution: str | None
    market: str | None
    competitors: str | None
    sector: str
    stage: str
    location: str
    business_model: str
    traction_summary: str
    team_summary: str | None
    growth_plan: str | None
    customer_count: int
    monthly_revenue: Decimal | None
    investors_approached: int | None
    funding_raised: Decimal | None
    skills: list[str]
    funding_need_min: Decimal | None
    funding_need_max: Decimal | None
    team_size: int
    is_registered: bool
    offered_salary_min: Decimal | None = None
    offered_salary_max: Decimal | None = None
    work_mode: WorkMode | None = None
    is_verified: bool
