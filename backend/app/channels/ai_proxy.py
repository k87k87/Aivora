import json
import logging
from typing import Dict, Any, List
from app.channels.base import ChannelAdapter
from app.models import BusinessInput
from app.services.tavily import search_tavily
from app.services.gemini import synthesize_ai_search_results
from app.services.matcher import match_business, match_snippet_mention, is_directory_or_generic
from app.db import get_cache, set_cache
from app.config import settings

logger = logging.getLogger(__name__)

class AIProxyChannel(ChannelAdapter):
    channel_id = "ai_proxy"
    channel_name = "AI Search (free proxy)"

    async def run(
        self, 
        prompt: str, 
        business: BusinessInput,
        bypass_cache: bool = False
    ) -> Dict[str, Any]:
        location_str = f"{business.city}, {business.country}"
        snippets = []
        
        # 1. Check cache for Tavily + Gemini synthesis (skipped if bypass_cache is True)
        cached_data = None if bypass_cache else get_cache(self.channel_id, prompt, location_str)
        if cached_data is not None:
            synth_results = cached_data.get("results", [])
            error = cached_data.get("error")
        else:
            # Step 1: Tavily Search
            tavily_res = await search_tavily(
                prompt=prompt,
                city=business.city,
                country=business.country
            )
            snippets = tavily_res.get("snippets", [])
            tavily_error = tavily_res.get("error")
            
            # Step 2: Gemini Synthesis
            synth_results = await synthesize_ai_search_results(
                prompt=prompt,
                location=location_str,
                search_snippets=snippets,
                business_name=business.name
            )
            error = tavily_error
            
            # Cache if we got valid results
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
                matched_type = "ai_citation"
                matched_source_url = source_url
                matched_name = name
                highest_score = score
            else:
                if not is_directory_or_generic(name):
                    clean_name = name.split("-")[0].split("|")[0].strip()
                    competitors_detail.append({
                        "name": clean_name,
                        "rank": pos,
                        "rank_type": "ai_citation",
                        "source_url": source_url
                    })
                    if clean_name not in competitor_names:
                        competitor_names.append(clean_name)

        # Snippet mention fallback if synthesis missed it but search snippets mention the business
        if not found and snippets:
            for idx, snip in enumerate(snippets[:8]):
                snip_text = snip.get("content", "") or snip.get("title", "")
                m, score, _ = match_snippet_mention(snip_text, business.name, business.website)
                if m and not found:
                    found = True
                    matched_rank = idx + 1
                    matched_type = "ai_citation"
                    matched_source_url = snip.get("url", "")
                    clean_title = snip.get("title", f"Result {idx+1}").split("-")[0].split("|")[0].strip()
                    matched_name = f"{business.name} (Cited in {clean_title})"
                    highest_score = score
                    break

        return {
            "channel": self.channel_id,
            "prompt": prompt,
            "found": found,
            "rank": matched_rank,
            "rank_type": matched_type or "not_found",
            "source_url": matched_source_url,
            "matched_name": matched_name,
            "match_score": highest_score if found else None,
            "competitors": competitor_names[:3],  # top 3 competitors
            "competitors_detail": competitors_detail[:10],
            "raw_text": json.dumps({"synthesized_count": len(synth_results)}),
            "error": error
        }
