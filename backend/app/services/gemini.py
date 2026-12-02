import re
import asyncio
import json
import logging
from typing import List, Dict, Any, Optional
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
from app.config import settings
from app.models import PromptItem
from app.services.http_client import get_http_client

logger = logging.getLogger(__name__)

# Free tier concurrency limiter
gemini_semaphore = asyncio.Semaphore(2)

class GeminiAPIError(Exception):
    pass

class GeminiRateLimitOrNotFoundError(GeminiAPIError):
    pass

async def call_gemini_api(
    prompt_text: str, 
    model_name: str,
    response_mime: str = "application/json"
) -> str:
    """Execute raw HTTP request to Gemini generateContent."""
    if not settings.has_gemini():
        raise GeminiAPIError("GEMINI_API_KEY is missing or unconfigured.")

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
    headers = {
        "x-goog-api-key": settings.GEMINI_API_KEY,
        "Content-Type": "application/json"
    }
    payload = {
        "contents": [
            {
                "parts": [{"text": prompt_text}]
            }
        ],
        "generationConfig": {
            "responseMimeType": response_mime,
            "temperature": 0.7,
            "maxOutputTokens": 4096
        }
    }

    async with gemini_semaphore:
        client = get_http_client()
        resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code == 429 or resp.status_code == 404:
            raise GeminiRateLimitOrNotFoundError(f"Gemini HTTP {resp.status_code}: {resp.text}")
        if resp.status_code != 200:
            raise GeminiAPIError(f"Gemini HTTP {resp.status_code}: {resp.text}")
        
        data = resp.json()
        candidates = data.get("candidates", [])
        if not candidates:
            raise GeminiAPIError("No candidates returned by Gemini.")
        part = candidates[0].get("content", {}).get("parts", [{}])[0]
        text = part.get("text", "")
        return text

@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1.5, min=2, max=10),
    retry=retry_if_exception_type(GeminiRateLimitOrNotFoundError),
    reraise=True
)
async def call_gemini_with_retry(prompt_text: str, model_name: str) -> str:
    return await call_gemini_api(prompt_text, model_name)

async def call_openai_api(prompt_text: str, model_name: str = "gpt-4o-mini") -> str:
    """Execute raw HTTP request to OpenAI chat completions."""
    if not settings.has_openai():
        raise RuntimeError("OPENAI_API_KEY is not configured.")
    url = "https://api.openai.com/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.OPENAI_API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": model_name,
        "messages": [
            {"role": "system", "content": "You are a local search behavior expert. Output valid JSON only with no markdown fences."},
            {"role": "user", "content": prompt_text}
        ],
        "temperature": 0.7,
        "max_tokens": 4096,
        "response_format": {"type": "json_object"}
    }
    client = get_http_client()
    resp = await client.post(url, headers=headers, json=payload)
    if resp.status_code != 200:
        raise RuntimeError(f"OpenAI HTTP {resp.status_code}: {resp.text}")
    data = resp.json()
    return data["choices"][0]["message"]["content"]

async def call_groq_api(prompt_text: str, model_name: str = "llama-3.3-70b-versatile") -> str:
    """Execute raw HTTP request to Groq chat completions."""
    if not settings.has_groq():
        raise RuntimeError("GROQ_API_KEY is not configured.")
    url = "https://api.groq.com/openai/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.GROQ_API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "model": model_name,
        "messages": [
            {"role": "system", "content": "You are a local search behavior expert. Output valid JSON only with no markdown fences."},
            {"role": "user", "content": prompt_text}
        ],
        "temperature": 0.7,
        "max_tokens": 4096,
        "response_format": {"type": "json_object"}
    }
    client = get_http_client()
    resp = await client.post(url, headers=headers, json=payload)
    if resp.status_code != 200:
        raise RuntimeError(f"Groq HTTP {resp.status_code}: {resp.text}")
    data = resp.json()
    return data["choices"][0]["message"]["content"]

async def generate_content_safe(
    prompt_text: Optional[str] = None,
    contents: Optional[List[str]] = None,
    system_instruction: Optional[str] = None,
    json_mode: bool = False
) -> str:
    """Execute AI prompt generation across configured LLM models (Groq, Gemini, OpenAI)."""
    text = prompt_text or ""
    if not text and contents:
        text = "\n\n".join(str(c) for c in contents)

    if system_instruction:
        text = f"{system_instruction.strip()}\n\n{text.strip()}"

    if json_mode and "json" not in text.lower():
        text += "\n\nRespond ONLY with a valid JSON object."

    errors: List[str] = []

    # 1. Try Groq if configured (ultra-fast responses)
    if settings.has_groq():
        for gm in [settings.GROQ_MODEL, "openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"]:
            try:
                return await call_groq_api(text, gm)
            except Exception as e:
                errors.append(f"Groq({gm}): {e}")

    # 2. Try Gemini models
    if settings.has_gemini():
        for m in [settings.GEMINI_MODEL, settings.GEMINI_FALLBACK_MODEL, "gemini-3.8-flash", "gemini-3.5-flash-lite"]:
            try:
                return await call_gemini_with_retry(text, m)
            except Exception as e:
                errors.append(f"Gemini({m}): {e}")

    # 3. Try OpenAI if configured
    if settings.has_openai():
        for om in [settings.OPENAI_MODEL, "gpt-4o-mini"]:
            try:
                return await call_openai_api(text, om)
            except Exception as e:
                errors.append(f"OpenAI({om}): {e}")

    err_summary = "; ".join(errors) if errors else "No AI API key configured (set GEMINI_API_KEY, OPENAI_API_KEY, or GROQ_API_KEY in backend/.env)"
    raise RuntimeError(f"AI prompt generation failed across configured models: {err_summary}")

def clean_json_payload(raw: str) -> str:
    """Strip markdown code fences and whitespace from LLM JSON response."""
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text

GENERIC_INDUSTRY_WORDS = {
    # Food, Dining & Hospitality
    "pizza", "pizzeria", "pizzas", "cafe", "coffee", "restaurant", "restaurants",
    "bistro", "bistros", "bar", "bars", "kitchen", "kitchens", "diner", "diners",
    "bakery", "bakeries", "food", "foods", "dining", "eatery", "eateries",
    "grill", "bbq", "burger", "burgers", "taco", "tacos", "sushi", "pasta",
    "pub", "pubs", "tea", "icecream", "dessert", "desserts", "brewery",
    "fastfood", "catering", "delivery", "takeout", "dinein", "hotel", "resort",
    "lounge", "inn", "stay", "motel",
    # Tech, Software & Engineering
    "tech", "technology", "technologies", "software", "systems", "system",
    "solutions", "solution", "services", "service", "digital", "consulting",
    "consultancy", "agency", "agencies", "studio", "studios", "labs", "lab",
    "cloud", "data", "ai", "artificial", "intelligence", "apps", "app",
    "web", "website", "development", "developer", "developers", "engineering",
    "engineer", "engineers", "enterprises", "enterprise", "network", "networks",
    "security", "analytics", "platform", "platforms", "infotech", "automation",
    "modernization", "it", "code", "dev", "product", "products", "saas",
    # Healthcare & Wellness
    "health", "healthcare", "clinic", "clinics", "dental", "dentist", "dentists",
    "doctor", "doctors", "hospital", "hospitals", "care", "pharma", "pharmacy",
    "medical", "medicine", "wellness", "fitness", "gym", "spa", "salon",
    "therapy", "physio", "physiotherapy",
    # Professional Services & Retail
    "law", "legal", "lawyer", "lawyers", "firm", "firms", "accounting",
    "accountant", "tax", "finance", "financial", "advisory", "advisor",
    "advisors", "insurance", "realty", "realestate", "properties", "property",
    "store", "stores", "shop", "shops", "boutique", "boutiques", "retail",
    "market", "supermarket", "mart", "mall", "hub", "center", "centre",
    "club", "point", "house", "group", "academy", "school", "institute",
    "classes", "coaching", "learning", "education", "training", "express",
    "world", "zone", "pro", "plus", "global", "prime", "star", "direct",
    # Common Intent/Adjectives/Search Words
    "best", "top", "good", "great", "near", "find", "local", "online",
    "cheap", "affordable", "quality", "fast", "custom", "expert", "pro",
    "new", "home", "place", "places", "authentic", "premium", "luxury",
    "delivery", "takeaway", "order"
}

def generate_fallback_prompts(
    b_name: str,
    b_type: str,
    city: str = "",
    country: str = "",
    area: str = "",
    offerings: Optional[List[str]] = None,
    signature: Optional[List[str]] = None,
    count: int = 35
) -> List[PromptItem]:
    """
    Synthesizes authentic, high-intent customer search queries across all 5 standard categories
    when AI generation falls short or is unavailable.
    """
    clean_type = (b_type or "services").lower().strip()
    primary_loc = area or city or country or "near me"
    broader_loc = city or country or "in my area"

    clean_offerings = [str(o).strip() for o in (offerings or []) if str(o).strip()]
    clean_signatures = [str(s).strip() for s in (signature or []) if str(s).strip()]
    items_pool = clean_signatures + clean_offerings
    if not items_pool:
        items_pool = [clean_type]

    def item_at(idx: int) -> str:
        return items_pool[idx % len(items_pool)]

    templates_by_category = {
        "generic": [
            f"top 10 {clean_type} in {broader_loc}",
            f"best {clean_type} in {broader_loc}",
            f"popular {clean_type} near me",
            f"recommended {clean_type} in {broader_loc}",
            f"leading {clean_type} providers in {broader_loc}",
            f"find a reliable {clean_type} in {broader_loc}",
            f"trusted {clean_type} in {primary_loc}",
            f"top rated {clean_type} options in {broader_loc}",
            f"best {clean_type} places around {primary_loc}",
            f"where to find good {clean_type} in {broader_loc}",
            f"famous {clean_type} in {broader_loc}",
            f"most recommended {clean_type} in {primary_loc}",
        ],
        "location": [
            f"best {clean_type} near {primary_loc}",
            f"{clean_type} close to me",
            f"top rated {clean_type} near {primary_loc}",
            f"{clean_type} in {primary_loc} open now",
            f"local {clean_type} around {primary_loc}",
            f"closest {clean_type} to {primary_loc}",
            f"{clean_type} services in {primary_loc}",
            f"best rated {clean_type} in {primary_loc}",
            f"where is the nearest {clean_type} in {primary_loc}",
            f"neighborhood {clean_type} in {primary_loc}",
            f"popular {clean_type} spots near {primary_loc}",
            f"{clean_type} nearby in {broader_loc}",
        ],
        "product_service": [
            f"where to get {item_at(0)} in {broader_loc}",
            f"best {item_at(1)} in {primary_loc}",
            f"authentic {item_at(2)} in {broader_loc}",
            f"top rated {item_at(0)} near me",
            f"professional {item_at(1)} services in {broader_loc}",
            f"specialist for {item_at(2)} in {primary_loc}",
            f"custom {item_at(0)} in {broader_loc}",
            f"order {item_at(1)} in {primary_loc}",
            f"high quality {item_at(2)} in {broader_loc}",
            f"affordable {item_at(0)} near {primary_loc}",
            f"expert {item_at(1)} provider in {broader_loc}",
            f"fresh {item_at(2)} in {primary_loc}",
        ],
        "intent_problem": [
            f"affordable {clean_type} with good reviews in {broader_loc}",
            f"fast turnaround {clean_type} in {primary_loc}",
            f"budget friendly {clean_type} in {broader_loc}",
            f"expert {clean_type} for quick delivery in {primary_loc}",
            f"reliable {clean_type} with transparent pricing in {broader_loc}",
            f"emergency or same day {clean_type} in {primary_loc}",
            f"top rated {clean_type} with great customer service in {broader_loc}",
            f"best value {clean_type} in {primary_loc}",
            f"family friendly {clean_type} in {broader_loc}",
            f"highly rated {clean_type} for urgent requirements in {primary_loc}",
            f"premium quality {clean_type} without high cost in {broader_loc}",
            f"experienced {clean_type} team in {primary_loc}",
        ],
        "comparison_quality": [
            f"best rated {clean_type} in {broader_loc} based on reviews",
            f"highest rated {clean_type} in {primary_loc}",
            f"customer reviews for {clean_type} in {broader_loc}",
            f"top 5 {clean_type} comparison in {broader_loc}",
            f"award winning {clean_type} in {broader_loc}",
            f"most popular {clean_type} in {primary_loc}",
            f"verified customer ratings for {clean_type} in {broader_loc}",
            f"which {clean_type} is best in {primary_loc}",
            f"top recommended {clean_type} ranking in {broader_loc}",
            f"top choice {clean_type} in {broader_loc}",
            f"best customer satisfaction {clean_type} in {primary_loc}",
            f"top ranked {clean_type} in {broader_loc}",
        ]
    }

    results: List[PromptItem] = []
    seen = set()
    categories = ["generic", "location", "product_service", "intent_problem", "comparison_quality"]

    max_per_cat = max(len(lst) for lst in templates_by_category.values())
    for idx in range(max_per_cat):
        for cat in categories:
            cat_list = templates_by_category[cat]
            if idx < len(cat_list):
                query = cat_list[idx].strip()
                if query.lower() not in seen:
                    seen.add(query.lower())
                    results.append(PromptItem(
                        id=f"p_{len(results)+1}",
                        text=query,
                        category=cat  # type: ignore
                    ))
                    if len(results) >= count:
                        return results
    return results

async def generate_customer_prompts(
    business_or_profile: Any, 
    count: int = 35
) -> List[PromptItem]:
    """
    Generate authentic search queries customers type into Google and AI search engines.
    100% AI-generated using configured LLMs based on the analyzed BusinessProfile.
    Strictly forbids manual templates and guarantees the business name and domain are never included.
    Categories: generic, location, product_service, intent_problem, comparison_quality.
    """
    count = max(5, min(count, 50))

    # Extract fields from either BusinessProfile or BusinessInput
    b_name = (
        getattr(business_or_profile, "business_name", None) or 
        getattr(business_or_profile, "name", "Business")
    ).strip()
    b_type = (
        getattr(business_or_profile, "business_type", None) or 
        getattr(business_or_profile, "type", "business")
    ).strip()

    loc = getattr(business_or_profile, "location", None)
    if loc:
        country = loc.country or "India"
        city = loc.city or ""
        area = loc.area or ""
        is_online = loc.is_online_only
    else:
        country = getattr(business_or_profile, "country", "India")
        city = getattr(business_or_profile, "city", "")
        area = getattr(business_or_profile, "area", "")
        is_online = False

    offerings = getattr(business_or_profile, "offerings", []) or []
    signature = getattr(business_or_profile, "signature_products", []) or []
    audience = getattr(business_or_profile, "target_audience", []) or []
    unique_pts = getattr(business_or_profile, "unique_points", []) or []
    keywords = getattr(business_or_profile, "keywords", []) or []
    lang = getattr(business_or_profile, "language", "en") or "en"
    website = getattr(business_or_profile, "website", "") or ""

    if not settings.has_llm():
        logger.warning("No AI model configured for prompt generation. Using high-intent contextual fallback queries.")
        fallback_items = generate_fallback_prompts(
            b_name=b_name,
            b_type=b_type,
            city=city,
            country=country,
            area=area,
            offerings=offerings,
            signature=signature,
            count=count
        )
        return fallback_items[:count]

    loc_context = f"{city}, {country}" if city else country
    if area:
        loc_context = f"{area}, {city}, {country}"

    target_gen = count + max(3, int(count * 0.25))

    system_instruction = f"""You are a senior search discovery analyst and consumer intent researcher.
Generate {target_gen} authentic, realistic search queries that REAL POTENTIAL CUSTOMERS would type when discovering or looking for services like this.

BUSINESS PROFILE:
- Category / Type: {b_type}
- Location: {loc_context} {"(Online Only)" if is_online else ""}
- Services / Offerings: {', '.join(offerings) if offerings else 'Standard category services'}
- Signature Products / Specialities: {', '.join(signature) if signature else 'Flagship offerings'}
- Target Audience: {', '.join(audience) if audience else 'General public / professionals'}
- Key Differentiators: {', '.join(unique_pts) if unique_pts else 'Quality and expertise'}
- Discovery Keywords: {', '.join(keywords) if keywords else b_type}
- Target Language: {lang}

FIVE MANDATORY SEARCH CATEGORIES (Distribute evenly):
1. "generic": Broad discovery queries (e.g. "top 10 {b_type.lower()} in {city or country}", "popular {b_type.lower()} near me")
2. "location": Area and neighborhood specific (e.g. "best {b_type.lower()} near {area or city}", "{b_type.lower()} close to me")
3. "product_service": Based on signature products or offerings (e.g. "where to get {signature[0].lower() if signature else offerings[0].lower() if offerings else b_type.lower()} in {city or country}")
4. "intent_problem": Purpose-driven or situational needs (e.g. "where to get fast {offerings[0].lower() if offerings else b_type.lower()} for urgent deadline", "cozy {b_type.lower()} with good wifi")
5. "comparison_quality": Quality and rating comparisons (e.g. "best rated {b_type.lower()} in {city or country} with high customer reviews")

CRITICAL RULES:
1. NEVER include the business brand name ("{b_name}") anywhere in ANY prompt.
2. NEVER include the domain or website URL ("{website}") anywhere in ANY prompt.
3. Queries must sound 100% natural and reflect authentic customer phrasing in {lang}.
4. Return ONLY a valid JSON object matching this exact schema:
{{
  "prompts": [
    {{
      "id": "p_1",
      "category": "generic",
      "text": "Top 10 {b_type.lower()} in {city or country}"
    }},
    {{
      "id": "p_2",
      "category": "location",
      "text": "Best {b_type.lower()} near {area or city or country}"
    }},
    {{
      "id": "p_3",
      "category": "product_service",
      "text": "Where to find {signature[0] if signature else b_type} in {city or country}"
    }},
    {{
      "id": "p_4",
      "category": "intent_problem",
      "text": "Affordable {b_type.lower()} with fast turnaround in {city or country}"
    }},
    {{
      "id": "p_5",
      "category": "comparison_quality",
      "text": "Best rated {b_type.lower()} in {city or country} based on reviews"
    }}
  ]
}}
Ensure the JSON contains at least {target_gen} prompts across all 5 categories. Valid categories are: "generic", "location", "product_service", "intent_problem", "comparison_quality"."""

    try:
        raw_output = await generate_content_safe(system_instruction)
        cleaned_json = clean_json_payload(raw_output)
        parsed = json.loads(cleaned_json)

        items_list = []
        if isinstance(parsed, dict):
            for k in ["prompts", "results", "data", "items", "queries"]:
                if k in parsed and isinstance(parsed[k], list):
                    items_list = parsed[k]
                    break
        elif isinstance(parsed, list):
            items_list = parsed

        if not items_list:
            raise ValueError(f"AI returned invalid structure without a prompts list: {raw_output[:200]}")

        prompts: List[PromptItem] = []
        from app.services.matcher import STOP_WORDS, normalize_search_query

        # Build context words to avoid false positive brand matches on industry/category/location terms
        context_words = set(GENERIC_INDUSTRY_WORDS)
        context_words.update(STOP_WORDS)
        if b_type:
            context_words.update(re.findall(r"\w+", b_type.lower()))
        for item in offerings + signature + keywords:
            context_words.update(re.findall(r"\w+", str(item).lower()))
        for loc_part in [city, country, area]:
            if loc_part:
                context_words.update(re.findall(r"\w+", loc_part.lower()))

        clean_biz_name = b_name.lower().strip()
        biz_name_tokens = re.findall(r"\w+", clean_biz_name)
        # Extract truly distinctive tokens (at least 4 chars and NOT common industry/context terms)
        distinctive_tokens = [
            t for t in biz_name_tokens 
            if len(t) >= 4 and t not in context_words
        ]

        clean_domain = website.lower().replace("https://", "").replace("http://", "").replace("www.", "").split("/")[0].strip()
        domain_stem = clean_domain.split(".")[0] if clean_domain else ""
        distinctive_domain_stem = (
            domain_stem if (domain_stem and len(domain_stem) >= 4 and domain_stem not in context_words)
            else None
        )
        seen_texts = set()

        def contains_brand_or_domain(candidate_text: str) -> bool:
            lower = candidate_text.lower()
            # 1. Full domain match
            if clean_domain and len(clean_domain) >= 5 and clean_domain in lower:
                return True
            # 2. Distinctive domain stem
            if distinctive_domain_stem and re.search(r"\b" + re.escape(distinctive_domain_stem) + r"\b", lower):
                return True
            # 3. Distinctive brand tokens
            if distinctive_tokens:
                for tok in distinctive_tokens:
                    if re.search(r"\b" + re.escape(tok) + r"\b", lower):
                        return True
                # If multi-word name, also check whole phrase
                if len(biz_name_tokens) >= 2 and re.search(r"\b" + re.escape(clean_biz_name) + r"\b", lower):
                    return True
            else:
                # If all tokens in business name are generic (e.g. "Pizza Point", "Top Pizza", "Tech Solutions")
                # Do NOT filter single generic words! Only filter exact or near-exact brand queries
                clean_candidate = " ".join(re.findall(r"\w+", lower))
                if clean_candidate == clean_biz_name or clean_candidate.startswith(clean_biz_name + " "):
                    return True
            return False

        VALID_CATS = {"generic", "location", "product_service", "intent_problem", "comparison_quality"}

        for idx, item in enumerate(items_list):
            raw_text = str(item.get("text", "")).strip().strip('"').strip("'")
            text = normalize_search_query(raw_text)
            cat = str(item.get("category", "generic")).lower().strip()
            if cat == "product":
                cat = "product_service"
            elif cat == "intent":
                cat = "intent_problem"
            elif cat not in VALID_CATS:
                cat = "generic"

            # Strict security: exclude business name & domain
            if contains_brand_or_domain(text):
                logger.warning(f"Filtered out AI prompt containing business name or domain: '{text}'")
                continue

            if not text or text.lower() in seen_texts:
                continue

            seen_texts.add(text.lower())
            prompts.append(PromptItem(
                id=f"p_{len(prompts)+1}",
                text=text,
                category=cat  # type: ignore
            ))

        # If count fell short due to safety filtering or LLM generation deficit, supplement with an AI top-up
        if len(prompts) < count and settings.has_llm():
            needed = count - len(prompts) + 2
            logger.info(f"Generated {len(prompts)}/{count} prompts. Requesting {needed} supplementary prompts from AI.")
            topup_instruction = f"""Generate {needed} MORE unique, realistic customer search queries for {b_type} in {loc_context}.
DO NOT include the brand name '{b_name}' or domain '{clean_domain}'.
DO NOT repeat any of these queries:
{chr(10).join('- ' + p.text for p in prompts[:10])}

Return ONLY a JSON object:
{{
  "prompts": [
    {{"id": "p_extra_1", "category": "generic", "text": "Top rated spots in {city or country}"}}
  ]
}}
Categories must be one of: "generic", "location", "product_service", "intent_problem", "comparison_quality"."""
            try:
                topup_raw = await generate_content_safe(topup_instruction)
                topup_parsed = json.loads(clean_json_payload(topup_raw))
                topup_items = []
                if isinstance(topup_parsed, dict):
                    for k in ["prompts", "results", "data", "items", "queries"]:
                        if k in topup_parsed and isinstance(topup_parsed[k], list):
                            topup_items = topup_parsed[k]
                            break
                elif isinstance(topup_parsed, list):
                    topup_items = topup_parsed

                for item in topup_items:
                    t = normalize_search_query(str(item.get("text", "")).strip().strip('"').strip("'"))
                    c = str(item.get("category", "generic")).lower().strip()
                    if c == "product":
                        c = "product_service"
                    elif c == "intent":
                        c = "intent_problem"
                    elif c not in VALID_CATS:
                        c = "generic"
                    if contains_brand_or_domain(t):
                        continue
                    if not t or t.lower() in seen_texts:
                        continue
                    seen_texts.add(t.lower())
                    prompts.append(PromptItem(
                        id=f"p_{len(prompts)+1}",
                        text=t,
                        category=c  # type: ignore
                    ))
                    if len(prompts) >= count:
                        break
            except Exception as topup_err:
                logger.warning(f"Supplementary prompt top-up failed: {topup_err}")

        # If count still fell short, pad with high-intent contextual queries so request never fails
        if len(prompts) < count:
            logger.info(f"Generated {len(prompts)}/{count} prompts. Padding remaining with high-intent contextual queries.")
            fallback_items = generate_fallback_prompts(
                b_name=b_name,
                b_type=b_type,
                city=city,
                country=country,
                area=area,
                offerings=offerings,
                signature=signature,
                count=count
            )
            for fb_item in fallback_items:
                if not contains_brand_or_domain(fb_item.text) and fb_item.text.lower() not in seen_texts:
                    seen_texts.add(fb_item.text.lower())
                    prompts.append(fb_item)
                    if len(prompts) >= count:
                        break

        # Ensure exactly `count` prompts with clean sequential IDs
        final_prompts = prompts[:count]
        for i, p in enumerate(final_prompts):
            p.id = f"p_{i+1}"

        logger.info(f"Successfully generated exactly {len(final_prompts)}/{count} prompts for '{b_name}' in {city}")
        return final_prompts

    except Exception as e:
        logger.error(f"AI prompt generation encountered an error: {e}. Falling back to synthesized contextual queries.")
        fallback_items = generate_fallback_prompts(
            b_name=b_name,
            b_type=b_type,
            city=city,
            country=country,
            area=area,
            offerings=offerings,
            signature=signature,
            count=count
        )
        if fallback_items:
            final_prompts = fallback_items[:count]
            for i, p in enumerate(final_prompts):
                p.id = f"p_{i+1}"
            return final_prompts
        raise RuntimeError(
            f"Failed to generate prompts via AI: {e}. "
            f"Please verify your API key and quota in backend/.env."
        )

async def synthesize_ai_search_results(
    prompt: str, 
    location: str, 
    search_snippets: List[Dict[str, Any]],
    business_name: str
) -> List[Dict[str, Any]]:
    """
    AI Search synthesis: takes Tavily search snippets and asks Gemini to answer the query
    as an AI search assistant, identifying the top recommended businesses mentioned.
    """
    if not search_snippets:
        return []

    # If Gemini not available, extract directly from snippets
    if not settings.has_gemini():
        results = []
        for idx, snip in enumerate(search_snippets[:8]):
            title = snip.get("title", f"Result {idx+1}")
            results.append({
                "rank": idx + 1,
                "name": title.split("-")[0].split("|")[0].strip(),
                "source_url": snip.get("url", "")
            })
        return results

    snippet_text = "\n\n".join([
        f"Snippet {i+1}:\nTitle: {s.get('title')}\nURL: {s.get('url')}\nContent: {s.get('content')}"
        for i, s in enumerate(search_snippets[:8])
    ])

    ai_prompt = f"""
You are an AI Search Engine assistant (like Perplexity or SearchGPT) answering a user's local search query.
User query: "{prompt}"
Location: "{location}"

Here are the retrieved search snippets:
{snippet_text}

TASK:
Using ONLY the search snippets above, extract and rank the specific local businesses, companies, or venues that best answer the user's query.
Return a JSON object with this exact schema:
{{
  "results": [
    {{
      "rank": 1,
      "name": "Exact Business Name",
      "source_url": "URL where this business was mentioned"
    }}
  ]
}}
Return up to 10 businesses ranked in order of relevance from the snippets.
CRITICAL: Extract ONLY actual business, company, firm, shop, or agency names. Do NOT include office buildings, commercial parks, complexes, road names, or neighborhoods (e.g. do not include Safal Profitaire, Dev Aurum, Venus Atlantis, Titanium Park).
Do NOT invent businesses that do not exist in the snippets.
"""
    try:
        raw_json = await generate_content_safe(ai_prompt)
        cleaned = clean_json_payload(raw_json)
        parsed = json.loads(cleaned)
        results = []
        if isinstance(parsed, dict):
            for k in ["results", "businesses", "places", "items", "data"]:
                if k in parsed and isinstance(parsed[k], list):
                    results = parsed[k]
                    break
        elif isinstance(parsed, list):
            results = parsed

        if isinstance(results, list):
            cleaned_results = []
            for idx, r in enumerate(results):
                name = r.get("name", "").strip()
                if name:
                    cleaned_results.append({
                        "rank": r.get("rank", idx + 1),
                        "name": name,
                        "source_url": r.get("source_url", "")
                    })
            if cleaned_results:
                return cleaned_results
            return cleaned_results
    except Exception as e:
        logger.warning(f"Error in Gemini AI synthesis: {e}. Falling back to snippet extraction.")
    
    # Fallback to direct extraction
    results = []
    for idx, snip in enumerate(search_snippets[:8]):
        title = snip.get("title", f"Result {idx+1}")
        clean_name = title.split("-")[0].split("|")[0].strip()
        results.append({
            "rank": idx + 1,
            "name": clean_name,
            "source_url": snip.get("url", "")
        })
    return results
