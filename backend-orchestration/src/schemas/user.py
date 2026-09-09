from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: int
    name: str
    email: str
    role: str
    created_at: datetime


class ProfileUpdateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    email: EmailStr
    # Omission (or an empty value from an older client) means no password change.
    password: str | None = Field(default=None, min_length=8, max_length=128)


class RoleUpdateRequest(BaseModel):
    role: str = Field(pattern="^(USER|ADMIN)$")
