"""Admin appeal-list and final-decision contracts (FR-21, FR-26)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class AdminAppealDecisionWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    decision: Literal["approved", "rejected"]
    notes: str = Field(min_length=1, max_length=1000)

    @field_validator("notes")
    @classmethod
    def trim_notes(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Decision notes cannot be blank")
        return normalized


class AdminAppealListItem(BaseModel):
    appeal_id: int
    verification_id: int
    user_id: int
    user_role: str
    reason: str
    added_evidence: str
    status: Literal["pending", "approved", "rejected"]
    decision_reason: str | None
    created_at: datetime
    reviewed_by: int | None
    reviewed_at: datetime | None

    model_config = ConfigDict(from_attributes=True)
