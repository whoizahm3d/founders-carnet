"""Read models for the role dashboards (FR-7, FR-10, FR-13, NFR-6)."""

from typing import Literal

from pydantic import BaseModel, Field

MatchStatus = Literal["recommended", "pending", "accepted", "declined"]


class MentorMatchItem(BaseModel):
    match_id: int
    startup_id: int
    startup_name: str
    founder_user_id: int
    founder_name: str
    profile_similarity: float = Field(ge=0, le=1)
    request_status: MatchStatus
    mutual_acceptance: bool
    contact_email: str | None


class MentorRequestsRead(BaseModel):
    incoming_requests: list[MentorMatchItem]
    active_mentees: list[MentorMatchItem]


class InvestorFounderMatch(BaseModel):
    match_id: int
    founder_user_id: int
    founder_name: str
    startup_id: int
    startup_name: str
    sector: str
    stage: str
    location: str
    profile_similarity: float = Field(ge=0, le=1)
    request_status: MatchStatus
    mutual_acceptance: bool
    contact_email: str | None


class InvestorFoundersRead(BaseModel):
    founders: list[InvestorFounderMatch]
    inbound_requests: list[InvestorFounderMatch]


class TalentOpenRole(BaseModel):
    job_id: int
    title: str
    employment_type: Literal["job", "internship"]
    location: str
    is_remote: bool


class TalentMatch(BaseModel):
    match_id: int
    startup_id: int
    startup_name: str
    sector: str
    stage: str
    location: str
    profile_similarity: float = Field(ge=0, le=1)
    request_status: MatchStatus
    mutual_acceptance: bool
    contact_email: str | None
    open_roles: list[TalentOpenRole]


class TalentMatchesRead(BaseModel):
    matches: list[TalentMatch]
