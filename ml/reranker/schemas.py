"""Pydantic schemas for synthetic startups, candidates, and training pairs."""

from typing import Literal

from pydantic import BaseModel, Field

StageType = Literal["idea", "mvp", "growth", "scaling"]
AvailabilityType = Literal["open", "limited", "closed"]
WorkModeType = Literal["onsite", "hybrid", "remote"]
EmploymentType = Literal["full_time", "part_time", "internship"]
CandidateType = Literal["mentor", "investor", "talent"]
SplitType = Literal["train", "validation", "test"]


class StudyStartup(BaseModel):
    startup_id: str
    name: str
    sector: str
    stage: StageType
    location: str
    business_model: str
    traction_summary: str
    customer_count: int = Field(ge=0)
    monthly_revenue: float | None = Field(default=None, ge=0)
    skills: list[str]
    funding_need_min: float | None = Field(default=None, ge=0)
    funding_need_max: float | None = Field(default=None, ge=0)
    team_size: int = Field(ge=1, le=200)
    is_registered: bool
    is_verified: bool
    offered_salary_min: float | None = Field(default=None, ge=0)
    offered_salary_max: float | None = Field(default=None, ge=0)
    work_mode: WorkModeType
    summary: str


class StudyCandidate(BaseModel):
    candidate_id: str
    candidate_type: CandidateType
    sector: str
    stages: list[StageType]
    skills: list[str]
    availability: AvailabilityType
    ticket_min: float | None = Field(default=None, ge=0)
    ticket_max: float | None = Field(default=None, ge=0)
    location: str
    is_open: bool
    is_verified: bool
    summary: str
    has_github: bool = False
    years_experience: int = Field(default=0, ge=0, le=20)
    expected_salary_min: float | None = Field(default=None, ge=0)
    expected_salary_max: float | None = Field(default=None, ge=0)
    preferred_work_mode: WorkModeType | None = None
    employment_type: EmploymentType | None = None


class StudyPair(BaseModel):
    pair_id: str
    split: SplitType
    startup_id: str
    candidate_id: str
    candidate_type: CandidateType
    rubric_version: str = "v1"
    factors: dict[str, float]
    same_city: int = Field(ge=0, le=1)
    team_size: int = Field(ge=1, le=200)
    is_registered: bool
    customer_count_log: float = Field(ge=0)
    monthly_revenue_log: float = Field(ge=0)
    salary_fit: float = Field(ge=0.0, le=1.0)
    work_mode_fit: float = Field(ge=0.0, le=1.0)
    has_github: int = Field(ge=0, le=1)
    years_experience: int = Field(ge=0, le=20)
    label: int | None = Field(default=None, ge=0, le=3)
    label_reason: str | None = None
    labeled: bool = False
    label_source: Literal["hard_rule", "pending_llm"] = "pending_llm"
