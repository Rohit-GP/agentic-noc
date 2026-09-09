from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from src.api.deps import get_current_user, require_admin
from src.core.database import get_db
from src.models.user import User
from src.schemas.user import ProfileUpdateRequest, RoleUpdateRequest, UserResponse
from src.services import user_service

router = APIRouter(prefix="/api/users", tags=["users"])


@router.patch("/me", response_model=UserResponse)
def update_me(payload: ProfileUpdateRequest, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    try:
        user, _ = user_service.update_profile(db, current_user, payload.name, str(payload.email), payload.password)
    except user_service.EmailAlreadyRegisteredError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")
    return user


@router.get("", response_model=list[UserResponse])
def get_users(_: User = Depends(require_admin), db: Session = Depends(get_db)):
    return user_service.list_users(db)


@router.patch("/{user_id}/role", response_model=UserResponse)
def change_role(user_id: int, payload: RoleUpdateRequest, current_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    try:
        return user_service.update_role(db, current_user, user_id, payload.role)
    except user_service.CannotChangeOwnRoleError:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You cannot change your own role")
    except user_service.UserNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
