import logging
from typing import Dict, Any, List, Optional
import httpx
from app.config import settings
from app.services.http_client import get_http_client

logger = logging.getLogger(__name__)

async def search_google_serper(
    prompt: str,
    country_code: str = "us",
    city: str = "",
    country: str = ""
) -> Dict[str, Any]:
    """
    Calls Serper Google Search API.
    Returns parsed places, organic, answerBox, peopleAlsoAsk, and any error.
    """
    gl = (country_code or "us").lower()[:2]
    location_str = f"{city}, {country}".strip(", ")

    if not settings.has_serper():
        logger.info("SERPER_API_KEY is not configured. Using simulated Google Search results for demo.")
        return generate_simulated_serper_results(prompt, city, country)

    url = "https://google.serper.dev/search"
    headers = {
        "X-API-KEY": settings.SERPER_API_KEY,
        "Content-Type": "application/json"
    }
    payload: Dict[str, Any] = {
        "q": prompt,
        "gl": gl,
        "hl": "en",
        "num": 50
    }
    if location_str:
        payload["location"] = location_str

    try:
        client = get_http_client()
        resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code == 403 or resp.status_code == 401:
            return {
                "error": f"Serper API key invalid or unauthorized (HTTP {resp.status_code})",
                "places": [],
                "organic": [],
                "answerBox": None,
                "peopleAlsoAsk": []
            }
        if resp.status_code == 429:
            return {
                "error": "Serper rate limit or credit limit reached (HTTP 429)",
                "places": [],
                "organic": [],
                "answerBox": None,
                "peopleAlsoAsk": []
            }
        if resp.status_code != 200:
            return {
                "error": f"Serper API returned HTTP {resp.status_code}: {resp.text[:200]}",
                "places": [],
                "organic": [],
                "answerBox": None,
                "peopleAlsoAsk": []
            }

        data = resp.json()
        return {
            "places": data.get("places", []),
            "organic": data.get("organic", []),
            "answerBox": data.get("answerBox"),
            "peopleAlsoAsk": data.get("peopleAlsoAsk", []),
            "error": None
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
