"""Authenticated role-filtered guides stored as repository Markdown."""

from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends

from app.dependencies import get_current_user
from app.guide_schemas import GuideListRead, GuideRead, GuideRole
from app.models import User

router = APIRouter(prefix="/api/v1/guides", tags=["guides"])
CurrentUser = Annotated[User, Depends(get_current_user)]
_GUIDE_DIR = Path(__file__).resolve().parents[2] / "guides"
_ROLES: tuple[GuideRole, ...] = ("all", "founder", "talent", "mentor", "investor", "admin")


@router.get("", response_model=GuideListRead)
def list_guides(user: CurrentUser) -> GuideListRead:
    user_role = user.role if user.role in _ROLES else "all"
    guides = [
        _read_guide(role)
        for role in _ROLES
        if role == "all" or role == user_role
        if (_GUIDE_DIR / f"{role}.md").is_file()
    ]
    return GuideListRead(guides=guides)


def _read_guide(role: GuideRole) -> GuideRead:
    guide_id = f"{role}-getting-started"
    body = (_GUIDE_DIR / f"{role}.md").read_text(encoding="utf-8").strip()
    title = next(
        (line[2:].strip() for line in body.splitlines() if line.startswith("# ")),
        f"{role.title()} guide",
    )
    return GuideRead(id=guide_id, title=title, role=role, body=body)
