from pydantic import BaseModel, Field
from typing import Optional, Literal, List, Dict, Any

class LocationProfile(BaseModel):
    country: str = Field(default="India", description="Country of the business")
    city: Optional[str] = Field(default=None, description="City name")
    area: Optional[str] = Field(default=None, description="Neighborhood, district, or area")
    address: Optional[str] = Field(default=None, description="Full street address if available")
    is_online_only: bool = Field(default=False, description="Whether the business operates strictly online")

class BusinessProfile(BaseModel):
    business_name: str = Field(..., min_length=1, description="Brand or business name")
    business_type: str = Field(..., min_length=1, description="Primary category or business type")
    offerings: List[str] = Field(default_factory=list, description="Services or general offerings")
    signature_products: List[str] = Field(default_factory=list, description="Key menu items or signature products")
    target_audience: List[str] = Field(default_factory=list, description="Target customer demographics or personas")
    location: LocationProfile = Field(default_factory=LocationProfile)
    price_level: Optional[str] = Field(default=None, description="Price tier e.g. $, $$, $$$")
    unique_points: List[str] = Field(default_factory=list, description="Unique selling propositions / differentiators")
    keywords: List[str] = Field(default_factory=list, description="Relevant search discovery keywords")
    language: str = Field(default="en", description="Primary site language code e.g. en")
    confidence: float = Field(default=1.0, ge=0.0, le=1.0, description="Extraction confidence score (0.0 to 1.0)")

class SiteAnalyzeRequest(BaseModel):
    url: str = Field(..., min_length=3, description="Website URL to analyze")

class SiteAnalyzeResponse(BaseModel):
    profile: BusinessProfile
    pages_scanned: List[str] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)

# Backward-compatibility adapter for legacy components
class BusinessInput(BaseModel):
    name: str
    type: str
    country: str
    country_code: Optional[str] = "in"
    city: str
    area: Optional[str] = None
    specialty: Optional[str] = None
    extra: Optional[str] = None
    website: Optional[str] = None

class PromptItem(BaseModel):
    id: str
    text: str
    category: Literal["generic", "location", "product_service", "intent_problem", "comparison_quality", "product", "intent"]

class PromptsGenerateRequest(BaseModel):
    profile: Optional[BusinessProfile] = None
    business: Optional[BusinessInput] = None
    count: int = Field(default=35, ge=5, le=60, description="Number of customer prompts (20, 35, 50)")

class PromptsGenerateResponse(BaseModel):
    prompts: List[PromptItem]

class RunCheckRequest(BaseModel):
    website_url: Optional[str] = Field(default=None, description="Target website URL (optional)")
    profile: BusinessProfile = Field(..., description="Reviewed business profile")
    prompts: List[PromptItem] = Field(..., min_length=1, description="Prompts to scan")
    channels: List[str] = Field(default=["google", "ai_proxy"])
    depth: Literal["quick", "deep"] = Field(default="deep", description="'quick' (Top 10) or 'deep' (Top 50)")
    bypass_cache: bool = Field(default=True, description="Bypass cache for live scan")

class CompetitorDetail(BaseModel):
    name: str
    rank: int
    source_url: Optional[str] = None
    rank_type: Optional[str] = None

class RunResultItem(BaseModel):
    channel: str
    prompt: str
    category: Optional[str] = "generic"
    found: bool
    rank: Optional[int] = None
    bucket: str = "not_in_top_50"  # top_3, top_10, top_11_50, not_in_top_50, not_in_top_10
    rank_type: Optional[str] = "not_found"  # organic, local_pack, ai_citation, not_found
    match_type: Optional[str] = None  # domain, name, third_party
    matched_url: Optional[str] = None
    page_found: Optional[int] = None
    pages_scanned: int = 1
    local_pack_rank: Optional[int] = None
    cited: bool = False
    mentioned: bool = False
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
    top_3_rate: float = 0.0
    top_10_rate: float = 0.0
    top_50_rate: float = 0.0
    local_pack_rate: float = 0.0
    average_rank: Optional[float] = None
    best_page: Optional[int] = None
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

class ProgressState(BaseModel):
    done: int = 0
    total: int = 0
    current_prompt: Optional[str] = None
    current_page: Optional[int] = None

class CheckStatusResponse(BaseModel):
    run_id: str
    status: Literal["queued", "running", "done", "failed"]
    progress: ProgressState = Field(default_factory=ProgressState)
    website_url: Optional[str] = None
    profile: Optional[BusinessProfile] = None
    channels: List[str]
    results: List[RunResultItem] = []
    summary: Optional[RunSummary] = None
    audit_id: Optional[str] = None
    audit: Optional[Dict[str, Any]] = None
    error: Optional[str] = None
    created_at: Optional[str] = None
    completed_at: Optional[str] = None

class RunHistoryItem(BaseModel):
    run_id: str
    website_url: Optional[str] = None
    business_name: str
    business_type: str
    business_city: str
    business_country: str
    channels: List[str]
    total_prompts: int
    overall_visibility_score: float
    status: str
    created_at: str
    audit_score: Optional[int] = None
    audit_status: Optional[str] = None

class HealthResponse(BaseModel):
    status: str
    channels: Dict[str, bool]
    message: str
    pagespeed: bool = False
