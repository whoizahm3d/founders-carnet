"""Typed request and model-output schemas for Features 2 to 4."""

from datetime import datetime
from decimal import Decimal
from typing import Literal

WorkMode = Literal["onsite", "hybrid", "remote"]
TalentEmploymentType = Literal["full_time", "part_time", "internship"]

from pydantic import (
    AnyHttpUrl,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

# ---------------------------------------------------------------------------
# Talent profile sub-models
# ---------------------------------------------------------------------------


class ExperienceEntry(BaseModel):
    """One entry in the talent's work-history list."""

    model_config = ConfigDict(extra="forbid")

    company: str = Field(min_length=1, max_length=120)
    role: str = Field(min_length=1, max_length=120)
    start_year: int = Field(ge=1950, le=2100)
    end_year: int | None = Field(default=None, ge=1950, le=2100)
    description: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def end_after_start(self) -> "ExperienceEntry":
        if self.end_year is not None and self.end_year < self.start_year:
            raise ValueError("end_year must be >= start_year")
        return self


class EducationEntry(BaseModel):
    """One entry in the talent's education history."""

    model_config = ConfigDict(extra="forbid")

    institution: str = Field(min_length=1, max_length=120)
    degree: str = Field(min_length=1, max_length=120)
    field_of_study: str | None = Field(default=None, max_length=120)
    start_year: int = Field(ge=1950, le=2100)
    end_year: int | None = Field(default=None, ge=1950, le=2100)

    @model_validator(mode="after")
    def end_after_start(self) -> "EducationEntry":
        if self.end_year is not None and self.end_year < self.start_year:
            raise ValueError("end_year must be >= start_year")
        return self


# ---------------------------------------------------------------------------
# TalentProfileWrite / TalentProfileRead
# ---------------------------------------------------------------------------


class TalentProfileWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    consent_accepted: bool
    github_url: AnyHttpUrl | None = None
    headline: str | None = Field(default=None, max_length=150)
    linkedin_url: AnyHttpUrl | None = None
    portfolio_url: AnyHttpUrl | None = None
    experience: list[ExperienceEntry] = Field(default_factory=list, max_length=10)
    education: list[EducationEntry] = Field(default_factory=list, max_length=5)
    expected_salary_min: Decimal | None = Field(default=None, ge=0)
    expected_salary_max: Decimal | None = Field(default=None, ge=0)
    preferred_work_mode: WorkMode | None = None
    employment_type: TalentEmploymentType | None = None

    @model_validator(mode="after")
    def validate_expected_salary_range(self) -> "TalentProfileWrite":
        if (
            self.expected_salary_min is not None
            and self.expected_salary_max is not None
            and self.expected_salary_min > self.expected_salary_max
        ):
            raise ValueError("expected_salary_max must be at least expected_salary_min")
        return self

    @field_validator("github_url")
    @classmethod
    def require_public_github_url(cls, value: AnyHttpUrl | None) -> AnyHttpUrl | None:
        if value is None:
            return None
        if value.scheme != "https" or value.username or value.password:
            raise ValueError("GitHub URL must use HTTPS without credentials")
        host = value.host.casefold().rstrip(".")
        if host != "github.com" and not host.endswith(".github.com"):
            raise ValueError("GitHub URL must use github.com")
        return value

    @field_validator("linkedin_url")
    @classmethod
    def require_linkedin_url(cls, value: AnyHttpUrl | None) -> AnyHttpUrl | None:
        if value is None:
            return None
        if value.scheme != "https" or value.username or value.password:
            raise ValueError("LinkedIn URL must use HTTPS without credentials")
        host = value.host.casefold().rstrip(".")
        if host != "linkedin.com" and not host.endswith(".linkedin.com"):
            raise ValueError("LinkedIn URL must use linkedin.com")
        return value

    @field_validator("portfolio_url")
    @classmethod
    def require_https_portfolio(cls, value: AnyHttpUrl | None) -> AnyHttpUrl | None:
        if value is None:
            return None
        if value.scheme != "https" or value.username or value.password:
            raise ValueError("Portfolio URL must use HTTPS without credentials")
        return value


class TalentProfileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    github_url: str | None
    headline: str | None
    linkedin_url: str | None
    portfolio_url: str | None
    experience: list[dict]
    education: list[dict]
    expected_salary_min: Decimal | None = None
    expected_salary_max: Decimal | None = None
    preferred_work_mode: WorkMode | None = None
    employment_type: TalentEmploymentType | None = None
    consent_version: str
    consented_at: datetime


class EcosystemProfileWrite(BaseModel):
    consent_accepted: bool
    sector: str = Field(min_length=1, max_length=100)
    stages: list[str] = Field(min_length=1, max_length=4)
    skills: list[str] = Field(default_factory=list, max_length=50)
    availability: Literal["open", "limited", "closed"]
    ticket_min: float | None = Field(default=None, ge=0)
    ticket_max: float | None = Field(default=None, ge=0)
    location: str = Field(min_length=1, max_length=255)
    summary: str = Field(min_length=1, max_length=3000)
    is_open: bool = True

    @model_validator(mode="after")
    def validate_profile_state(self) -> "EcosystemProfileWrite":
        if self.availability == "closed" and self.is_open:
            raise ValueError("A closed profile must set is_open to false")
        if (
            self.ticket_min is not None
            and self.ticket_max is not None
            and self.ticket_min > self.ticket_max
        ):
            raise ValueError("ticket_max must be at least ticket_min")
        return self


class EcosystemProfileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    sector: str
    stages: list[str]
    skills: list[str]
    availability: Literal["open", "limited", "closed"]
    ticket_min: float | None
    ticket_max: float | None
    location: str
    summary: str
    is_open: bool
    consent_version: str
    consented_at: datetime


class MatchRead(BaseModel):
    id: int
    startup_id: int
    startup_name: str
    candidate_user_id: int
    candidate_role: str
    sector: str
    location: str
    semantic_similarity: float
    score: float
    factors: dict[str, float]
    founder_accepted: bool
    candidate_accepted: bool
    mutual_acceptance: bool
    request_status: Literal["recommended", "pending", "accepted", "declined"]
    contact_email: str | None


class DimensionResult(BaseModel):
    dimension: Literal[
        "problem_clarity",
        "market_definition",
        "differentiation",
        "business_model_coherence",
        "traction",
        "team",
        "scalability",
    ]
    score: int = Field(ge=1, le=5)
    reasoning: str = Field(min_length=1, max_length=1200)
    next_action: str = Field(min_length=1, max_length=500)


class ReadinessResult(BaseModel):
    dimensions: list[DimensionResult] = Field(min_length=7, max_length=7)
    rubric_version: Literal["readiness-v1"] = "readiness-v1"

    @model_validator(mode="after")
    def require_all_dimensions_once(self) -> "ReadinessResult":
        expected = {
            "problem_clarity",
            "market_definition",
            "differentiation",
            "business_model_coherence",
            "traction",
            "team",
            "scalability",
        }
        actual = [item.dimension for item in self.dimensions]
        if set(actual) != expected or len(actual) != len(set(actual)):
            raise ValueError("All seven readiness dimensions must appear exactly once")
        return self


class SinceLastScoreRead(BaseModel):
    previous_score: float
    overall_delta: float
    dimension_deltas: dict[str, int]
    completed_actions_count: int
    practice_sessions_count: int
    profile_changed_since_last_score: bool
    evidence_used: bool


class ReadinessRead(BaseModel):
    id: int
    startup_id: int
    rubric_version: str
    result: ReadinessResult
    since_last_score: SinceLastScoreRead | None = None
    created_at: datetime


class ReadinessScore(BaseModel):
    score: int = Field(ge=1, le=5)
    reasoning: str = Field(min_length=1, max_length=1200)
    next_action: str | None = Field(default=None, max_length=500)


class PitchTurnResult(BaseModel):
    next_question: str | None = Field(default=None, max_length=8000)
    finished: bool
    clarity: ReadinessScore | None = None
    confidence: ReadinessScore | None = None
    content: ReadinessScore | None = None
    note: str | None = Field(default=None, max_length=8000)

    @model_validator(mode="after")
    def match_completion_fields(self) -> "PitchTurnResult":
        scores = (self.clarity, self.confidence, self.content)
        has_all_scores = all(score is not None for score in scores)
        has_note = bool(self.note and self.note.strip())
        if self.finished:
            if self.next_question is not None:
                raise ValueError("A finished pitch must not contain a next question")
            if not has_all_scores and not has_note:
                raise ValueError(
                    "A finished pitch must contain all three scores or a completion note"
                )
        if not self.finished:
            if not self.next_question:
                if has_all_scores:
                    self.finished = True
                    return self
                self.next_question = "Could you tell me more about that?"
            if has_note:
                merged = f"{self.note.strip()}\n\n{self.next_question}"
                self.next_question = merged[:8000]
            self.note = None
            self.clarity = None
            self.confidence = None
            self.content = None
        return self


class AdvisorSummaryResult(BaseModel):
    key_takeaways: list[str] = Field(min_length=1, max_length=6)
    what_went_well: list[str] = Field(min_length=1, max_length=5)
    what_to_improve: list[str] = Field(min_length=1, max_length=5)
    next_steps: list[str] = Field(min_length=2, max_length=4)


class ActionItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    startup_id: int
    session_id: int | None = None
    session_persona: str | None = None
    text: str
    dimension: str | None = None
    status: Literal["todo", "done"]
    created_at: datetime
    completed_at: datetime | None = None


class ActionItemUpdate(BaseModel):
    status: Literal["todo", "done"]


class TopicScoreResult(BaseModel):
    clarity: ReadinessScore
    specificity: ReadinessScore
    evidence: ReadinessScore
    key_takeaways: list[str] = Field(min_length=1, max_length=6)
    what_went_well: list[str] = Field(min_length=1, max_length=5)
    what_to_improve: list[str] = Field(min_length=1, max_length=5)
    next_steps: list[str] = Field(min_length=2, max_length=4)


class PitchStart(BaseModel):
    startup_id: int
    persona: str = Field(min_length=1, max_length=100)


class PitchAnswer(BaseModel):
    answer: str

    @field_validator("answer", mode="before")
    @classmethod
    def strip_edges_keep_newlines(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("Answer must be a string")  # noqa: TRY004
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Answer must not be empty")
        if len(cleaned) > 2000:
            raise ValueError("Answer must be at most 2000 characters")
        return cleaned


class PitchTurnRead(BaseModel):
    turn_number: int
    speaker: str
    content: str


class PitchSessionRead(BaseModel):
    id: int
    startup_id: int
    persona: str
    status: Literal["active", "incomplete", "completed"]
    scores: dict[str, object] | None
    rubric_version: str
    created_at: datetime
    completed_at: datetime | None
    turns_used: int = 0
    max_turns: int = 8
    turns: list[PitchTurnRead]
