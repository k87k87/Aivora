import json
import logging
from typing import Dict, Any, List
from app.channels.base import ChannelAdapter
from app.models import BusinessInput
from app.services.tavily import search_tavily
from app.services.gemini import synthesize_ai_search_results
from app.services.matcher import match_business
from app.db import get_cache, set_cache
from app.config import settings

logger = logging.getLogger(__name__)

class ChatGPTChannel(ChannelAdapter):
    channel_id = "chatgpt"
    channel_name = "ChatGPT Search"

    async def run(
        self, 
        prompt: str, 
        business: BusinessInput,
        bypass_cache: bool = False
    ) -> Dict[str, Any]:
        location_str = f"{business.city}, {business.country}"
        
        cached_data = None if bypass_cache else get_cache(self.channel_id, prompt, location_str)
        if cached_data is not None:
            synth_results = cached_data.get("results", [])
            error = cached_data.get("error")
        else:
            tavily_res = await search_tavily(
                prompt=f"{prompt} site recommendations reviews",
                city=business.city,
                country=business.country
            )
            snippets = tavily_res.get("snippets", [])
            tavily_error = tavily_res.get("error")
            
            synth_results = await synthesize_ai_search_results(
                prompt=prompt,
                location=location_str,
                search_snippets=snippets,
                business_name=business.name
            )
            error = tavily_error
            
            if synth_results:
                set_cache(
                    self.channel_id, 
                    prompt, 
                    location_str, 
                    {"results": synth_results, "error": error}, 
                    settings.CACHE_TTL_HOURS
                )

        competitors_detail: List[Dict[str, Any]] = []
        competitor_names: List[str] = []

        found = False
        matched_rank = None
        matched_type = None
        matched_source_url = None
        matched_name = None
        highest_score = 0.0

        for item in synth_results:
            name = item.get("name", "")
            pos = item.get("rank", len(competitors_detail) + 1)
            source_url = item.get("source_url", "")

            is_match, score, reason = match_business(
                candidate_name=name,
                candidate_url=source_url,
                target_name=business.name,
                target_website=business.website
            )

            if is_match and not found:
                found = True
                matched_rank = pos
                matched_type = "chatgpt_recommendation"
                matched_source_url = source_url
                matched_name = name
                highest_score = score
            else:
                competitors_detail.append({
                    "name": name,
                    "rank": pos,
                    "rank_type": "chatgpt_recommendation",
                    "source_url": source_url
                })
                if name not in competitor_names:
                    competitor_names.append(name)

        return {
            "channel": self.channel_id,
            "prompt": prompt,
            "found": found,
            "rank": matched_rank,
            "rank_type": matched_type or "not_found",
            "source_url": matched_source_url,
            "matched_name": matched_name,
            "match_score": highest_score if found else None,
            "competitors": competitor_names[:3],
            "competitors_detail": competitors_detail[:10],
            "raw_text": json.dumps({"engine": "ChatGPT Search", "results_count": len(synth_results)}),
            "error": error
        }
