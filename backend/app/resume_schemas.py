"""Resume optimization input and output contracts (FR-5, NFR-7)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class ResumeLineSuggestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    line_number: int = Field(ge=1)
    before: str = Field(min_length=1, max_length=2000)
    after: str = Field(min_length=1, max_length=2000)
    reasoning: str = Field(min_length=1, max_length=500)


class ResumeOptimizationResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    suggestions: list[ResumeLineSuggestion] = Field(max_length=30)


class ResumeTailorRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    job_description: str = Field(min_length=50, max_length=6000)


class AtsCheckItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    check: str = Field(min_length=1, max_length=120)
    status: Literal["pass", "fix"]
    note: str = Field(min_length=1, max_length=400)


class KeywordMatchResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    matched: list[str] = Field(default_factory=list, max_length=25)
    missing: list[str] = Field(default_factory=list, max_length=25)


class BulletRewrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    before: str = Field(min_length=1, max_length=2000)
    after: str = Field(min_length=1, max_length=2000)
    reason: str = Field(min_length=1, max_length=500)


class TailoredResumeResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ats_checks: list[AtsCheckItem] = Field(min_length=1, max_length=10)
    keyword_match: KeywordMatchResult | None = None
    bullet_rewrites: list[BulletRewrite] = Field(min_length=3, max_length=6)
    summary_suggestion: str = Field(min_length=1, max_length=800)
    priority_fixes: list[str] = Field(min_length=1, max_length=3)


class ResumeOptimizationRead(BaseModel):
    id: int
    status: Literal["complete", "generation_failed"]
    target_role: str
    suggestions: list[ResumeLineSuggestion] | None
    job_description: str | None = None
    tailored_result: TailoredResumeResult | None = None
    prompt_version: str
    model_name: str
    created_at: datetime
