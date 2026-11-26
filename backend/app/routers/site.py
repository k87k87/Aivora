import logging
from fastapi import APIRouter, HTTPException
from app.models import SiteAnalyzeRequest, SiteAnalyzeResponse
from app.services.site_analyzer import analyze_website

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/site", tags=["Site Analyzer"])

@router.post("/analyze", response_model=SiteAnalyzeResponse)
async def analyze_site_endpoint(req: SiteAnalyzeRequest):
    try:
        profile, pages_scanned, warnings = await analyze_website(req.url)
        return SiteAnalyzeResponse(
            profile=profile,
            pages_scanned=pages_scanned,
            warnings=warnings
        )
    except ValueError as val_err:
        raise HTTPException(status_code=400, detail=str(val_err))
    except Exception as e:
        logger.error(f"Error in analyze_site_endpoint: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to analyze website: {str(e)}")
