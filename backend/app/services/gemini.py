import re
import asyncio
import json
import logging
from typing import List, Dict, Any, Optional, Tuple
import httpx
from tenacity import retry, stop_after_attempt, wait_exponential, retry_if_exception_type
from app.config import settings
from app.models import BusinessInput, PromptItem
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

    if not settings.has_llm():
        raise RuntimeError(
            "No AI model configured for prompt generation. "
            "Please configure GEMINI_API_KEY, OPENAI_API_KEY, or GROQ_API_KEY in backend/.env."
        )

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
        clean_biz_name = b_name.lower().strip()
        from app.services.matcher import strip_business_stopwords, normalize_search_query
        brand_core = strip_business_stopwords(b_name).lower().strip()
        brand_tokens = [t for t in brand_core.split() if len(t) >= 4]

        clean_domain = website.lower().replace("https://", "").replace("http://", "").replace("www.", "").split("/")[0].strip()
        domain_stem = clean_domain.split(".")[0] if clean_domain else ""
        seen_texts = set()

        def contains_brand_or_domain(candidate_text: str) -> bool:
            lower = candidate_text.lower()
            if clean_biz_name and len(clean_biz_name) >= 3 and clean_biz_name in lower:
                return True
            if brand_core and len(brand_core) >= 4 and re.search(r"\b" + re.escape(brand_core) + r"\b", lower):
                return True
            for tok in brand_tokens:
                if re.search(r"\b" + re.escape(tok) + r"\b", lower):
                    return True
            if clean_domain and len(clean_domain) >= 4 and clean_domain in lower:
                return True
            if domain_stem and len(domain_stem) >= 4 and domain_stem in lower:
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
        if len(prompts) < count:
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
                    t = str(item.get("text", "")).strip().strip('"').strip("'")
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

        if not prompts:
            raise ValueError(f"AI generated 0 valid prompts after safety filtering: {raw_output[:200]}")

        # Ensure exactly `count` prompts with clean sequential IDs
        final_prompts = prompts[:count]
        for i, p in enumerate(final_prompts):
            p.id = f"p_{i+1}"

        logger.info(f"Successfully generated exactly {len(final_prompts)}/{count} 100% AI prompts for '{b_name}' in {city}")
        return final_prompts

    except Exception as e:
        logger.error(f"AI prompt generation failed: {e}")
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
