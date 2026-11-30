"""Public contact form contracts (FR-22, NFR-9)."""

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class ContactMessageWrite(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=120)
    email: EmailStr = Field(max_length=254)
    message: str = Field(min_length=1, max_length=5000)

    @field_validator("name", "message")
    @classmethod
    def trim_and_require_content(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Field cannot contain only whitespace")
        return normalized

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()


class ContactMessageRead(BaseModel):
    id: int
    status: str = "received"
