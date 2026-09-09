"""
FastAPI application entry point.

Usage:
    uvicorn src.main:app --reload
"""

from __future__ import annotations

import asyncio
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from src.api import approvals, auth, diagnosis_jobs, targets, users
from src.core.config import settings
from src.core.database import Base, engine
import src.models  # noqa: F401 - ensures every model is registered on Base.metadata before create_all()
from src.websocket import job_status

logging.basicConfig(level=logging.INFO)

app = FastAPI(
    title="InfraPilot Backend Orchestration",
    description="Owns the diagnostic job lifecycle, REST API, JWT auth, and the human-in-the-loop approval gate.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(targets.router)
app.include_router(diagnosis_jobs.router)
app.include_router(approvals.router)
app.include_router(users.router)
app.include_router(job_status.router)


@app.on_event("startup")
def on_startup() -> None:
    # Prototype-grade schema bootstrap - see docs/backend.md for why this
    # is create_all() rather than Alembic migrations at this stage.
    Base.metadata.create_all(bind=engine)
    # This project currently uses create_all() rather than a migration tool.
    # Preserve existing prototype databases when introducing token revocation.
    inspector = inspect(engine)
    if "users" in inspector.get_table_names() and "session_version" not in {column["name"] for column in inspector.get_columns("users")}:
        with engine.begin() as connection:
            connection.execute(text("ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 0"))
    job_status.set_main_loop(asyncio.get_event_loop())


@app.get("/health", tags=["health"])
def health() -> dict:
    return {"status": "ok"}
