"""User profile and admin-only role-management operations."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from src.core.security import hash_password
from src.models.user import User


class EmailAlreadyRegisteredError(Exception):
    pass


class UserNotFoundError(Exception):
    pass


class CannotChangeOwnRoleError(Exception):
    pass


def update_profile(db: Session, user: User, name: str, email: str, password: str | None) -> tuple[User, bool]:
    duplicate = db.scalar(select(User).where(User.email == email, User.user_id != user.user_id))
    if duplicate is not None:
        raise EmailAlreadyRegisteredError(email)

    credentials_changed = user.email != email or bool(password)
    user.name = name
    user.email = email
    if password:
        user.password_hash = hash_password(password)
    if credentials_changed:
        user.session_version += 1
    db.commit()
    db.refresh(user)
    return user, credentials_changed


def list_users(db: Session) -> list[User]:
    return list(db.scalars(select(User).order_by(User.created_at.desc())))


def update_role(db: Session, actor: User, user_id: int, role: str) -> User:
    if actor.user_id == user_id:
        raise CannotChangeOwnRoleError()
    user = db.get(User, user_id)
    if user is None:
        raise UserNotFoundError(user_id)
    user.role = role
    # A changed role must take effect immediately, including for active tokens.
    user.session_version += 1
    db.commit()
    db.refresh(user)
    return user
