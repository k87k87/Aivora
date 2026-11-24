import logging
from fastapi import APIRouter, HTTPException
from app.models import PromptsGenerateRequest, PromptsGenerateResponse
from app.services.gemini import generate_customer_prompts

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/prompts", tags=["Prompts"])

@router.post("/generate", response_model=PromptsGenerateResponse)
async def generate_prompts(req: PromptsGenerateRequest):
    try:
        prompts = await generate_customer_prompts(req.business, req.count)
        return PromptsGenerateResponse(prompts=prompts)
    except Exception as e:
        logger.error(f"Error in prompt generation endpoint: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to generate customer prompts: {str(e)}")
