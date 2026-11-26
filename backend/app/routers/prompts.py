import logging
from fastapi import APIRouter, HTTPException
from app.models import PromptsGenerateRequest, PromptsGenerateResponse
from app.services.gemini import generate_customer_prompts

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/prompts", tags=["Prompts"])

@router.post("/generate", response_model=PromptsGenerateResponse)
async def generate_prompts(req: PromptsGenerateRequest):
    try:
        target = req.profile or req.business
        if not target:
            raise HTTPException(status_code=400, detail="Either 'profile' or 'business' must be provided.")
        prompts = await generate_customer_prompts(target, req.count)
        return PromptsGenerateResponse(prompts=prompts)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error in prompt generation endpoint: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to generate customer prompts: {str(e)}")
