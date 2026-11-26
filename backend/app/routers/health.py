from fastapi import APIRouter
from app.config import settings
from app.models import HealthResponse

router = APIRouter(prefix="/api", tags=["Health"])

@router.get("/health", response_model=HealthResponse)
async def get_health():
    channel_status = settings.get_channel_status()
    all_configured = channel_status["google"] and channel_status["ai_proxy"]
    
    return HealthResponse(
        status="ok" if all_configured else "degraded",
        channels=channel_status,
        message="All free channels active" if all_configured else "Some API keys are not yet configured in backend/.env (running with demo fallbacks)",
        pagespeed=settings.has_pagespeed()
    )
