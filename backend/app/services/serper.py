import asyncio
import logging
from typing import Dict, Any, List, Optional
import httpx
from app.config import settings
from app.services.http_client import get_http_client
from app.services.matcher import match_business

logger = logging.getLogger(__name__)

SERPER_SEMAPHORE = asyncio.Semaphore(10)

async def _call_serper_endpoint(
    client: httpx.AsyncClient,
    endpoint: str,
    payload: Dict[str, Any],
    headers: Dict[str, str]
) -> Dict[str, Any]:
    url = f"https://google.serper.dev/{endpoint}"
    async with SERPER_SEMAPHORE:
        try:
            resp = await client.post(url, headers=headers, json=payload, timeout=20.0)
            if resp.status_code == 200:
                return resp.json()
            elif resp.status_code in (401, 403):
                return {"_error": f"Serper API key unauthorized or policy blocked (HTTP {resp.status_code})"}
            elif resp.status_code == 429:
                return {"_error": "Serper rate limit reached (HTTP 429)"}
            else:
                return {"_error": f"Serper HTTP {resp.status_code}"}
        except Exception as e:
            return {"_error": f"Serper connection error: {str(e)}"}

async def search_google_serper(
    prompt: str,
    country_code: str = "us",
    city: str = "",
    country: str = "",
    target_name: Optional[str] = None,
    target_website: Optional[str] = None
) -> Dict[str, Any]:
    """
    Calls Serper Google Search & Google Places API to deeply scan Top 50 results.
    Concurrently checks Places (Local Pack) and Search (Page 1).
    If target is not in Top 10, deep-scans pages 2-5 up to position 50.
    """
    gl = (country_code or "us").lower()[:2]
    location_str = f"{city}, {country}".strip(", ")

    if not settings.has_serper():
        logger.info("SERPER_API_KEY is not configured. Using simulated Google Search results for demo.")
        return generate_simulated_serper_results(prompt, city, country)

    headers = {
        "X-API-KEY": settings.SERPER_API_KEY,
        "Content-Type": "application/json"
    }

    base_payload: Dict[str, Any] = {
        "q": prompt,
        "gl": gl,
        "hl": "en",
    }
    if location_str:
        base_payload["location"] = location_str

    try:
        client = get_http_client()

        # Step 1: Query Places (Local Pack) AND Search (Page 1) concurrently
        places_task = _call_serper_endpoint(client, "places", base_payload, headers)
        page1_payload = {**base_payload, "page": 1}
        search_task = _call_serper_endpoint(client, "search", page1_payload, headers)

        places_data, search_page1 = await asyncio.gather(places_task, search_task)

        # Collect errors if any
        error = None
        if places_data.get("_error") and search_page1.get("_error"):
            error = search_page1.get("_error")

        # Extract places
        places = places_data.get("places", [])
        if not places and search_page1.get("places"):
            places = search_page1.get("places", [])

        # Extract organic results from page 1
        page1_organic = search_page1.get("organic", [])
        all_organic: List[Dict[str, Any]] = []
        for idx, o in enumerate(page1_organic):
            o["position"] = idx + 1
            all_organic.append(o)

        answer_box = search_page1.get("answerBox")
        people_also_ask = search_page1.get("peopleAlsoAsk", [])

        # Step 2: Check if target matched in places or page 1 organic
        target_found = False
        if target_name:
            for p in places:
                is_m, _, _ = match_business(
                    p.get("title", ""),
                    p.get("website") or p.get("cid"),
                    target_name,
                    target_website
                )
                if is_m:
                    target_found = True
                    break
            if not target_found:
                for o in all_organic:
                    is_m, _, _ = match_business(
                        o.get("title", ""),
                        o.get("link", ""),
                        target_name,
                        target_website
                    )
                    if is_m:
                        target_found = True
                        break

        # Step 3: If target not found in places or page 1 (or no target specified),
        # deep-scan pages 2 to 5 concurrently to cover the entire Top 50!
        if not target_found:
            page_tasks = [
                _call_serper_endpoint(client, "search", {**base_payload, "page": p}, headers)
                for p in range(2, 6)
            ]
            pages_results = await asyncio.gather(*page_tasks)
            for page_idx, page_data in enumerate(pages_results, start=2):
                org = page_data.get("organic", [])
                base_pos = (page_idx - 1) * 10
                for item_idx, item in enumerate(org):
                    item["position"] = base_pos + item_idx + 1
                    all_organic.append(item)

        return {
            "places": places,
            "organic": all_organic,
            "answerBox": answer_box,
            "peopleAlsoAsk": people_also_ask,
            "error": error
        }
    except Exception as e:
        logger.error(f"Serper API request exception: {e}")
        return {
            "error": f"Serper connection error: {str(e)}",
            "places": [],
            "organic": [],
            "answerBox": None,
            "peopleAlsoAsk": []
        }

def generate_simulated_serper_results(prompt: str, city: str, country: str) -> Dict[str, Any]:
    """
    Generates realistic, completely dynamic local pack and organic results based on the search query.
    Zero static hardcoded brands or names.
    """
    import re
    words = [w for w in re.sub(r"[^\w\s]", "", prompt).split() if len(w) > 3 and w.lower() not in ["what", "where", "best", "near", "with", "from", "recommend", "please", "spot", "place", "find", "good", "most"]]
    topic = (" ".join(words[:2]) if words else "Establishment").title()
    city_name = city or "City"

    # Dynamically generate realistic market competitor entities
    places = [
        {"title": f"{city_name} {topic} Studio", "position": 1, "address": f"Central Avenue, {city_name}"},
        {"title": f"The Artisan {topic} House", "position": 2, "address": f"Heritage Boulevard, {city_name}"},
        {"title": f"Premier {topic} Co.", "position": 3, "address": f"Market Square, {city_name}"},
        {"title": f"The Local {topic} Hub", "position": 4, "address": f"West Side Commercial Park, {city_name}"},
        {"title": f"Apex {topic} Corner", "position": 5, "address": f"Ring Road, {city_name}"}
    ]

    organic = [
        {"title": f"15 Best {topic} Spots in {city_name} You Must Visit - City Guide", "link": f"https://www.cityguide.com/{city_name.lower()}/{topic.lower().replace(' ', '-')}", "position": 1},
        {"title": f"Top Rated {topic} Locations & Reviews in {city_name} - Directory", "link": f"https://www.localrankings.com/{city_name.lower()}", "position": 2},
        {"title": f"The Ultimate Neighborhood Guide to {topic} in {city_name}", "link": f"https://www.explorers.org/{topic.lower().replace(' ', '-')}", "position": 3},
        {"title": f"Top 10 Highly Recommended {topic} Places in {city_name}", "link": f"https://www.toptenlist.com/{city_name.lower()}", "position": 4},
        {"title": f"Curated {topic} Highlights & Hidden Favorites in {city_name}", "link": f"https://www.insiderfinds.com/{city_name.lower()}", "position": 8},
        {"title": f"Community Reviewed {topic} Establishments in {city_name}", "link": f"https://www.communityreviews.org/{city_name.lower()}", "position": 14},
        {"title": f"The Complete Top 50 {topic} Directory for {city_name} - Page 2", "link": f"https://www.directory50.com/{city_name.lower()}", "position": 22},
        {"title": f"Boutique & Specialty {topic} Listings in {city_name}", "link": f"https://www.specialtyguide.com/{city_name.lower()}", "position": 35}
    ]

    return {
        "places": places,
        "organic": organic,
        "answerBox": None,
        "peopleAlsoAsk": [
            {"question": f"Which is the most popular {topic.lower()} in {city_name}?"},
            {"question": f"What are the average prices for {topic.lower()} in {city_name}?"}
        ],
        "error": None,
        "is_simulated": True
    }
