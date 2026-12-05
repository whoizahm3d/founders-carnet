"""Email verification request and response contracts (FR-22, NFR-4)."""

from pydantic import BaseModel, ConfigDict, Field


class EmailVerificationWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    token: str = Field(min_length=20, max_length=256)


class EmailVerificationCodeWrite(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)

    code: str = Field(pattern=r"^\d{6}$")


class EmailVerificationMessage(BaseModel):
    message: str
