"""Job board request and response contracts (FR-6, FR-24, FR-25)."""

import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

EmploymentType = Literal["job", "internship"]
ApplicationStatus = Literal[
    "submitted", "reviewing", "shortlisted", "accepted", "rejected", "withdrawn"
]
_PK_PHONE_RE = re.compile(r"^(?:\+?92|0)(3\d{9})$")


def _reject_whitespace_only(value: str) -> str:
    if not value.strip():
        raise ValueError("Field cannot contain only whitespace")
    return value


def _validate_screening_questions(value: list[str] | None) -> list[str] | None:
    if value is None:
        return None
    if len(value) > 5:
        raise ValueError("At most 5 screening questions are allowed")
    cleaned: list[str] = []
    for raw in value:
        q = raw.strip() if isinstance(raw, str) else ""
        if len(q) < 5 or len(q) > 300:
            raise ValueError("Each screening question must be between 5 and 300 characters")
        cleaned.append(q)
    return cleaned


def normalize_pk_phone(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = re.sub(r"[\s\-()]+", "", value.strip())
    if not stripped:
        return None
    match = _PK_PHONE_RE.fullmatch(stripped)
    if not match:
        raise ValueError(
            "Enter a valid Pakistani mobile number, such as +92 300 1234567 or 0300 1234567"
        )
    return f"+92{match.group(1)}"


class JobListingCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=10, max_length=20_000)
    employment_type: EmploymentType
    location: str = Field(min_length=2, max_length=255)
    is_remote: bool = False
    screening_questions: list[str] | None = None

    @field_validator("title", "description", "location")
    @classmethod
    def require_nonblank_text(cls, value: str) -> str:
        return _reject_whitespace_only(value)

    @field_validator("screening_questions")
    @classmethod
    def check_screening_questions(cls, value: list[str] | None) -> list[str] | None:
        return _validate_screening_questions(value)


class JobListingPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, min_length=10, max_length=20_000)
    employment_type: EmploymentType | None = None
    location: str | None = Field(default=None, min_length=2, max_length=255)
    is_remote: bool | None = None
    status: Literal["open", "closed"] | None = None
    screening_questions: list[str] | None = None

    @field_validator("title", "description", "location")
    @classmethod
    def require_nonblank_text(cls, value: str) -> str:
        return _reject_whitespace_only(value)

    @field_validator("screening_questions")
    @classmethod
    def check_screening_questions(cls, value: list[str] | None) -> list[str] | None:
        return _validate_screening_questions(value)

    @model_validator(mode="after")
    def require_update_values(self) -> "JobListingPatch":
        if not self.model_fields_set:
            raise ValueError("At least one listing field must be provided")
        if any(getattr(self, field) is None for field in self.model_fields_set):
            raise ValueError("Listing fields cannot be set to null")
        return self


class JobListingRead(BaseModel):
    id: int
    startup_id: int
    startup_name: str
    title: str
    description: str
    employment_type: EmploymentType
    location: str
    is_remote: bool
    screening_questions: list[str] | None = None
    status: Literal["open", "closed"]
    created_at: datetime
    updated_at: datetime | None


class ScreeningAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question: str = Field(min_length=1, max_length=300)
    answer: str = Field(min_length=1, max_length=2_000)

    @field_validator("question", "answer")
    @classmethod
    def strip_and_require(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Answer cannot be empty")
        return cleaned


class ProfileSnapshotRead(BaseModel):
    headline: str | None = None
    skills: list[str] = Field(default_factory=list)
    experience: list[dict[str, object]] = Field(default_factory=list)
    education: list[dict[str, object]] = Field(default_factory=list)
    linkedin_url: str | None = None
    portfolio_url: str | None = None
    github_url: str | None = None


class ResumeSummaryRead(BaseModel):
    id: int
    target_role: str
    status: str
    created_at: datetime
    priority_fixes: list[str] = Field(default_factory=list)
    ats_score_note: str | None = None


class JobApplicationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cover_letter: str | None = Field(default=None, max_length=5_000)
    phone: str | None = Field(default=None, max_length=32)
    share_contact: bool = False
    resume_optimization_id: int | None = None
    answers: list[ScreeningAnswer] | None = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        return normalize_pk_phone(value)


class JobApplicationStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["reviewing", "shortlisted", "accepted", "rejected"]


class TalentJobApplicationRead(BaseModel):
    id: int
    job_id: int
    job_title: str
    startup_id: int
    startup_name: str
    status: ApplicationStatus
    cover_letter: str | None
    phone: str | None = None
    share_contact: bool = False
    candidate_email: str | None = None
    resume_optimization_id: int | None = None
    resume_summary: ResumeSummaryRead | None = None
    answers: list[ScreeningAnswer] | None = None
    profile_snapshot: ProfileSnapshotRead | None = None
    created_at: datetime
    updated_at: datetime | None


class FounderJobApplicationRead(BaseModel):
    id: int
    job_id: int
    candidate_user_id: int
    candidate_full_name: str
    candidate_email: str | None = None
    phone: str | None = None
    share_contact: bool = False
    status: ApplicationStatus
    cover_letter: str | None
    resume_optimization_id: int | None = None
    resume_summary: ResumeSummaryRead | None = None
    answers: list[ScreeningAnswer] | None = None
    profile_snapshot: ProfileSnapshotRead | None = None
    created_at: datetime
    updated_at: datetime | None
