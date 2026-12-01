"""Account maintenance request and response contracts (FR-22, FR-23)."""

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas import UserRead


class UserProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(min_length=1, max_length=255)

    @field_validator("full_name")
    @classmethod
    def trim_full_name(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Full name cannot be blank")
        return normalized


class PasswordChangeWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


__all__ = ["PasswordChangeWrite", "UserProfileUpdate", "UserRead"]
