"""Static guide response contracts (FR-22, NFR-9)."""

from typing import Literal

from pydantic import BaseModel

GuideRole = Literal["all", "founder", "talent", "mentor", "investor", "admin"]


class GuideRead(BaseModel):
    id: str
    title: str
    role: GuideRole
    body: str


class GuideListRead(BaseModel):
    guides: list[GuideRead]
