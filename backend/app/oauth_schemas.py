"""OAuth state response contract."""

from datetime import datetime

from pydantic import BaseModel


class OAuthStateRead(BaseModel):
    state: str
    expires_at: datetime
