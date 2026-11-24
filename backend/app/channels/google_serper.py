import json
import logging
from typing import Dict, Any, List
from app.channels.base import ChannelAdapter
from app.models import BusinessInput
from app.services.serper import search_google_serper
from app.services.matcher import match_business, match_snippet_mention, is_directory_or_generic
from app.db import get_cache, set_cache
from app.config import settings

logger = logging.getLogger(__name__)

class GoogleSerperChannel(ChannelAdapter):
    channel_id = "google"
    channel_name = "Google Search"

    async def run(
        self, 
        prompt: str, 
        business: BusinessInput,
        bypass_cache: bool = False
    ) -> Dict[str, Any]:
        location_str = f"{business.city}, {business.country}"
        country_code = business.country_code or "us"
        
        # 1. Check cache (skipped if bypass_cache is requested)
        cached_data = None if bypass_cache else get_cache(self.channel_id, prompt, location_str)
        if cached_data is not None:
            serper_res = cached_data
        else:
            serper_res = await search_google_serper(
                prompt=prompt,
                country_code=country_code,
                city=business.city,
                country=business.country,
                target_name=business.name,
                target_website=business.website
            )
            # Cache if successful
            if not serper_res.get("error"):
                set_cache(self.channel_id, prompt, location_str, serper_res, settings.CACHE_TTL_HOURS)

        error = serper_res.get("error")
        places = serper_res.get("places", [])
        organic = serper_res.get("organic", [])

        # Process candidates in order: places (local pack) first, then organic
        # Track competitors appearing
        competitors_detail: List[Dict[str, Any]] = []
        competitor_names: List[str] = []

        found = False
        matched_rank = None
        matched_type = None
        matched_source_url = None
        matched_name = None
        highest_score = 0.0

        # Check Places (Local Pack)
        for p in places:
            title = p.get("title", "")
            pos = p.get("position", len(competitors_detail) + 1)
            p_url = p.get("website") or p.get("cid") or ""

            is_match, score, reason = match_business(
                candidate_name=title,
                candidate_url=p_url,
                target_name=business.name,
                target_website=business.website
            )

            if is_match and not found:
                found = True
                matched_rank = pos
                matched_type = "local_pack"
                matched_source_url = p_url
                matched_name = title
                highest_score = score
            else:
                if not is_directory_or_generic(title):
                    competitors_detail.append({
                        "name": title,
                        "rank": pos,
                        "rank_type": "local_pack",
                        "source_url": p_url
                    })
                    if title not in competitor_names:
                        competitor_names.append(title)

        # Check Organic
        for o in organic:
            title = o.get("title", "")
            snippet = o.get("snippet", "")
            pos = o.get("position", len(competitors_detail) + 1)
            link = o.get("link", "")

            # 1. Check title & URL match
            is_match, score, reason = match_business(
                candidate_name=title,
                candidate_url=link,
                target_name=business.name,
                target_website=business.website
            )

            # 2. Check snippet mention if title didn't match directly
            if not is_match and snippet:
                snip_match, snip_score, snip_reason = match_snippet_mention(
                    snippet=snippet,
                    target_name=business.name,
                    target_website=business.website
                )
                if snip_match:
                    is_match = True
                    score = snip_score
                    reason = snip_reason

            if is_match and (not found or (matched_rank is not None and pos < matched_rank)):
                found = True
                matched_rank = pos
                matched_type = "organic"
                matched_source_url = link
                if reason == "brand_in_snippet" and is_directory_or_generic(title):
                    clean_guide = title.split("-")[0].split("|")[0].strip()
                    matched_name = f"{business.name} (Featured in {clean_guide})"
                else:
                    matched_name = title
                highest_score = score
            else:
                # Filter out roundups, listicles, and directory titles so they don't appear as rival competitors!
                if not is_directory_or_generic(title):
                    clean_title = title.split("-")[0].split("|")[0].strip()
                    competitors_detail.append({
                        "name": clean_title,
                        "rank": pos,
                        "rank_type": "organic",
                        "source_url": link
                    })
                    if clean_title not in competitor_names:
                        competitor_names.append(clean_title)

        return {
            "channel": self.channel_id,
            "prompt": prompt,
            "found": found,
            "rank": matched_rank,
            "rank_type": matched_type or "not_found",
            "source_url": matched_source_url,
            "matched_name": matched_name,
            "match_score": highest_score if found else None,
            "competitors": competitor_names[:3],  # top 3 competitors shown instead
            "competitors_detail": competitors_detail[:25],
            "raw_text": json.dumps({"places": len(places), "organic": len(organic)}),
            "error": error
        }
