"""Library search backend: local, shadow comparison or Mopple with local fallback."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict

from .deps import services

router = APIRouter(prefix="/api/knowledge")


class KnowledgePatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    backend: Literal["local", "shadow", "mopple"]


@router.get("/settings")
def get_settings(request: Request):
    return services(request).knowledge_summary()


@router.put("/settings")
def put_settings(request: Request, body: KnowledgePatch):
    svc = services(request)
    svc.set_knowledge_backend(body.backend)
    return svc.knowledge_summary()
