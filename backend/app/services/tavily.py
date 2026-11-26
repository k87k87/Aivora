import logging
from typing import Dict, Any, List
import httpx
from app.config import settings
from app.services.http_client import get_http_client
from app.services.matcher import normalize_search_query

logger = logging.getLogger(__name__)

async def search_tavily(prompt: str, city: str = "", country: str = "") -> Dict[str, Any]:
    """
    Calls Tavily Search API.
    Returns list of snippets [{title, url, content}] and error if any.
    """
    prompt = normalize_search_query(prompt)
    query_str = f"{prompt} in {city}, {country}".strip(" ,")

    if not settings.has_tavily():
        logger.info("TAVILY_API_KEY not configured. Using simulated Tavily snippets for demo.")
        return generate_simulated_tavily_snippets(prompt, city, country)

    url = "https://api.tavily.com/search"
    headers = {
        "Authorization": f"Bearer {settings.TAVILY_API_KEY}",
        "Content-Type": "application/json"
    }
    payload = {
        "query": query_str,
        "search_depth": "basic",
        "max_results": 20
    }

    try:
        client = get_http_client()
        resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code == 401 or resp.status_code == 403:
            return {
                "error": f"Tavily API key unauthorized or quota exceeded (HTTP {resp.status_code})",
                "snippets": []
            }
        if resp.status_code != 200:
            return {
                "error": f"Tavily returned HTTP {resp.status_code}: {resp.text[:200]}",
                "snippets": []
            }

        data = resp.json()
        raw_results = data.get("results", [])
        snippets: List[Dict[str, str]] = []
        for r in raw_results:
            snippets.append({
                "title": r.get("title", ""),
                "url": r.get("url", ""),
                "content": r.get("content", "")
            })
        return {
            "snippets": snippets,
            "error": None
        }
    except Exception as e:
        logger.error(f"Tavily search exception: {e}")
        return {
            "error": f"Tavily connection error: {str(e)}",
            "snippets": []
        }

def generate_simulated_tavily_snippets(prompt: str, city: str, country: str) -> Dict[str, Any]:
    """
    Generates dynamic search snippets for offline/demo mode based purely on the prompt query.
    Zero static hardcoded brands or names.
    """
    import re
    # Extract meaningful keywords from prompt
    words = [w for w in re.sub(r"[^\w\s]", "", prompt).split() if len(w) > 3 and w.lower() not in ["what", "where", "best", "near", "with", "from", "recommend", "please", "spot", "place", "find", "good"]]
    main_topic = " ".join(words[:2]).title() if words else "Local Experience"
    
    city_name = city or "City"
    snippets = [
        {
            "title": f"The Definitive Guide to {main_topic} in {city_name} - City Magazine",
            "url": f"https://citymag.guide/{city_name.lower().replace(' ', '-')}/{main_topic.lower().replace(' ', '-')}",
            "content": f"Discover top-ranked locations for {main_topic} in {city_name}. Customer reviews, atmosphere rankings, and local favorites for 2026."
        },
        {
            "title": f"Top 10 Rated Spots for {main_topic} near {city_name} - Local Directory",
            "url": f"https://localrating.org/{city_name.lower().replace(' ', '-')}",
            "content": f"Independent customer reviews and community ratings for top providers of {main_topic} in and around {city_name}."
        },
        {
            "title": f"Best {main_topic} Hubs & Hidden Gems in {city_name} - Travelers Choice",
            "url": f"https://travelchoices.net/explore/{city_name.lower().replace(' ', '-')}",
            "content": f"A comprehensive neighborhood evaluation of where to enjoy the finest {main_topic} across {city_name}."
        },
        {
            "title": f"Top Rated Customer Experiences in {city_name} for {main_topic}",
            "url": f"https://reviewhub.com/{city_name.lower().replace(' ', '-')}",
            "content": f"Verified reviews highlighting service quality, hospitality, and value for {main_topic} enthusiasts in {city_name}."
        }
    ]

    return {
        "snippets": snippets,
        "error": None,
        "is_simulated": True
    }
