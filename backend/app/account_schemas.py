"""Account maintenance request and response contracts (FR-22, FR-23)."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas import UserRead, validate_person_name


class UserProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(min_length=1, max_length=255)

    @field_validator("full_name")
    @classmethod
    def trim_full_name(cls, value: str) -> str:
        return validate_person_name(value)


class PasswordChangeWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class VerificationStatusRead(BaseModel):
    status: str | None = None
    reason: str | None = None
    can_appeal: bool = False


class OnboardingEventRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event: Literal["seen", "tour_completed", "tour_dismissed"]


__all__ = [
    "OnboardingEventRequest",
    "PasswordChangeWrite",
    "UserProfileUpdate",
    "UserRead",
    "VerificationStatusRead",
]
