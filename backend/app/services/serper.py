import asyncio
import logging
from typing import Dict, Any
from app.config import settings
from app.services.http_client import get_http_client
from app.services.matcher import normalize_search_query

logger = logging.getLogger(__name__)

SERPER_SEMAPHORE = asyncio.Semaphore(10)

async def fetch_serper_page(
    prompt: str,
    country_code: str = "us",
    city: str = "",
    country: str = "",
    page: int = 1
) -> Dict[str, Any]:
    """
    Fetch a single page of Serper search results with pagination.
    Returns {places, organic, error, status_code}.
    """
    prompt = normalize_search_query(prompt)
    gl = (country_code or "us").lower()[:2]
    location_str = f"{city}, {country}".strip(", ")

    settings.reload_if_env_changed()
    if not settings.has_serper():
        logger.info("SERPER_API_KEY is not configured. Using simulated page.")
        return generate_simulated_page(prompt, city, country, page)

    url = "https://google.serper.dev/search"
    headers = {
        "X-API-KEY": settings.SERPER_API_KEY,
        "Content-Type": "application/json"
    }
    payload: Dict[str, Any] = {
        "q": prompt,
        "gl": gl,
        "hl": "en",
        "num": 10,
        "page": page
    }
    if location_str and not location_str.startswith(","):
        payload["location"] = location_str

    async with SERPER_SEMAPHORE:
        try:
            client = get_http_client()
            resp = await client.post(url, headers=headers, json=payload, timeout=15.0)
            
            if resp.status_code in (401, 403):
                return {
                    "error": f"Serper API key unauthorized or quota exhausted (HTTP {resp.status_code})",
                    "status_code": resp.status_code,
                    "places": [],
                    "organic": []
                }
            if resp.status_code == 429:
                return {
                    "error": "Serper rate limit or credit quota exceeded (HTTP 429)",
                    "status_code": 429,
                    "places": [],
                    "organic": []
                }
            if resp.status_code != 200:
                err_detail = ""
                try:
                    err_json = resp.json()
                    err_detail = err_json.get("message") or err_json.get("error") or ""
                except Exception:
                    err_detail = resp.text[:150].strip()
                err_msg = (
                    f"Serper API: {err_detail} (HTTP {resp.status_code})"
                    if err_detail
                    else f"Serper API returned HTTP {resp.status_code}"
                )
                return {
                    "error": err_msg,
                    "status_code": resp.status_code,
                    "places": [],
                    "organic": []
                }

            data = resp.json()
            places = data.get("places", [])

            # For page 1, if no inline places returned, attempt places endpoint
            if page == 1 and not places and location_str:
                try:
                    places_url = "https://google.serper.dev/places"
                    p_resp = await client.post(places_url, headers=headers, json=payload, timeout=10.0)
                    if p_resp.status_code == 200:
                        places = p_resp.json().get("places", [])
                except Exception as p_err:
                    logger.debug(f"Places endpoint fallback skipped: {p_err}")

            return {
                "places": places,
                "organic": data.get("organic", []),
                "error": None,
                "status_code": 200
            }
        except Exception as e:
            logger.error(f"Serper request exception: {e}")
            return {
                "error": f"Serper connection error: {str(e)}",
                "status_code": 500,
                "places": [],
                "organic": []
            }

def generate_simulated_page(prompt: str, city: str, country: str, page: int = 1) -> Dict[str, Any]:
    """Generates realistic simulated organic and places results for demo mode."""
    import re
    words = [w for w in re.sub(r"[^\w\s]", "", prompt).split() if len(w) > 3]
    topic = (" ".join(words[:2]) if words else "Business").title()
    city_name = city or "City"

    places = []
    if page == 1:
        places = [
            {"title": f"{city_name} {topic} Central", "position": 1, "address": f"Main Rd, {city_name}"},
            {"title": f"The Premier {topic} Studio", "position": 2, "address": f"Market Square, {city_name}"},
            {"title": f"Elite {topic} Solutions", "position": 3, "address": f"Tech Park, {city_name}"}
        ]

    start_pos = (page - 1) * 10
    organic = [
        {
            "title": f"Top Rated {topic} in {city_name} - Provider #{start_pos + i + 1}",
            "link": f"https://provider-{start_pos + i + 1}.example.com",
            "snippet": f"Leading destination for {topic} in {city_name} with verified customer ratings.",
            "position": i + 1
        }
        for i in range(10)
    ]

    return {
        "places": places,
        "organic": organic,
        "error": None,
        "status_code": 200
    }
