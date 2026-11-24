from pydantic import BaseModel, Field
from typing import Optional, Literal, List, Dict, Any

class BusinessInput(BaseModel):
    name: str = Field(..., min_length=1, description="Business name, e.g. Bournvita Cafe")
    type: str = Field(..., min_length=1, description="Type of business, e.g. Cafe, Dental Clinic")
    country: str = Field(..., min_length=2, description="Country name, e.g. India, United States")
    country_code: Optional[str] = Field("in", description="2-letter ISO country code lowercase, e.g. in, us")
    city: str = Field(..., min_length=1, description="City, e.g. Ahmedabad, San Francisco")
    area: Optional[str] = Field(None, description="Neighborhood or area, e.g. Prahladnagar, SoMa")
    specialty: Optional[str] = Field(None, description="Best product or signature offering, e.g. Bournvita, Espresso")
    extra: Optional[str] = Field(None, description="Additional context or target audience")
    website: Optional[str] = Field(None, description="Website URL, e.g. https://example.com")

class PromptItem(BaseModel):
    id: str
    text: str
    category: Literal["generic", "location", "product", "intent"]

class PromptsGenerateRequest(BaseModel):
    business: BusinessInput
    count: int = Field(default=25, ge=5, le=60, description="Number of customer prompts to generate (5-60)")

class PromptsGenerateResponse(BaseModel):
    prompts: List[PromptItem]

class RunCheckRequest(BaseModel):
    business: BusinessInput
    prompts: List[PromptItem]
    channels: List[str] = Field(default=["google", "ai_proxy"])
    bypass_cache: bool = Field(default=True, description="If true, bypass database cache and run live searches")

class CompetitorDetail(BaseModel):
    name: str
    rank: int
    source_url: Optional[str] = None
    rank_type: Optional[str] = None

class RunResultItem(BaseModel):
    prompt: str
    category: Optional[str] = "generic"
    channel: str
    found: bool
    rank: Optional[int] = None
    rank_type: Optional[str] = None  # "local_pack", "organic", "ai_citation", or "not_found"
    source_url: Optional[str] = None
    matched_name: Optional[str] = None
    match_score: Optional[float] = None
    competitors: List[str] = []
    competitors_detail: Optional[List[CompetitorDetail]] = []
    error: Optional[str] = None

class CompetitorFrequency(BaseModel):
    name: str
    count: int
    best_rank: int

class ChannelSummary(BaseModel):
    channel: str
    channel_name: str
    visibility_score: float  # 0 to 100 percentage
    average_rank: Optional[float] = None
    found_count: int
    total_count: int
    top_competitors: List[CompetitorFrequency] = []
    category_scores: Dict[str, float] = {}

class RunSummary(BaseModel):
    overall_visibility_score: float
    total_prompts: int
    found_prompts: int
    average_rank: Optional[float] = None
    channels: Dict[str, ChannelSummary]
    top_competitors_overall: List[CompetitorFrequency] = []

class CheckStatusResponse(BaseModel):
    run_id: str
    status: Literal["queued", "running", "done", "failed"]
    progress: Dict[str, int] = {"done": 0, "total": 0}
    business: BusinessInput
    channels: List[str]
    results: List[RunResultItem] = []
    summary: Optional[RunSummary] = None
    error: Optional[str] = None
    created_at: Optional[str] = None
    completed_at: Optional[str] = None

class RunHistoryItem(BaseModel):
    run_id: str
    business_name: str
    business_type: str
    business_city: str
    business_country: str
    channels: List[str]
    total_prompts: int
    overall_visibility_score: float
    status: str
    created_at: str

class HealthResponse(BaseModel):
    status: str
    channels: Dict[str, bool]
    message: Optional[str] = None
