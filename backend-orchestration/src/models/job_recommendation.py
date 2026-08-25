"""
JobRecommendation - implementation-level normalization table, not a
separate domain entity in the class diagram.

The class diagram's `DiagnosisJob.recommendations : String` is a
multi-valued attribute (a list of remediation suggestions). Storing that
as a single JSON-encoded TEXT column violates 1NF (column values must be
atomic), which then rules out 2NF/3NF for that column. This table
decomposes it into one row per recommendation, each depending only on
`job_id` - proper 3NF.

The class diagram stays at 7 entities; this is a physical-schema-only
decomposition of one attribute, not a new logical concept (same
justification as, say, splitting a multi-valued "phone numbers" attribute
out of a Person table).
"""

from __future__ import annotations

from sqlalchemy import BigInteger, ForeignKey, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from src.core.database import Base


class JobRecommendation(Base):
    __tablename__ = "job_recommendations"
    __table_args__ = (UniqueConstraint("job_id", "recommendation", name="uq_job_recommendation"),)

    recommendation_id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    job_id: Mapped[str] = mapped_column(
        UUID(as_uuid=False), ForeignKey("diagnosis_jobs.job_id", ondelete="CASCADE"), nullable=False
    )
    recommendation: Mapped[str] = mapped_column(Text, nullable=False)

    job: Mapped["DiagnosisJob"] = relationship(back_populates="job_recommendations")
