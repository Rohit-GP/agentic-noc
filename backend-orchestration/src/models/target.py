"""Target - maps to the class diagram's Target entity (the thing being diagnosed)."""

from __future__ import annotations

from sqlalchemy import BigInteger, CheckConstraint, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.core.database import Base


class Target(Base):
    __tablename__ = "targets"
    __table_args__ = (
        # Kept aligned with schemas/target.py's Pydantic pattern
        # (^(SERVER|APPLICATION|NETWORK)$) - if you add a new type at the
        # API layer, update this CHECK in the same change, or the DB will
        # reject rows the API layer already accepted.
        CheckConstraint("type IN ('SERVER','APPLICATION','NETWORK')", name="chk_targets_type"),
    )

    target_id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    # UNIQUE: the same domain/IP/hostname shouldn't be registered as two
    # separate targets - would split evidence/history across duplicates.
    identifier: Mapped[str] = mapped_column(String(255), nullable=False, unique=True)
    type: Mapped[str] = mapped_column(String(32), nullable=False)  # SERVER | APPLICATION | NETWORK

    diagnosis_jobs: Mapped[list["DiagnosisJob"]] = relationship(back_populates="target")

    def get_identifier(self) -> str:
        return self.identifier

    def get_type(self) -> str:
        return self.type
