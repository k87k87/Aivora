import json
import logging
from typing import Dict, Any, List, Optional
from app.channels.base import ChannelAdapter
from app.services.tavily import search_tavily
from app.services.gemini import synthesize_ai_search_results
from app.services.matcher import match_result, extract_clean_domain, is_directory_or_generic, normalize_search_query
from app.db import get_cache, set_cache
from app.config import settings

logger = logging.getLogger(__name__)

class AIProxyChannel(ChannelAdapter):
    channel_id = "ai_proxy"
    channel_name = "AI Search (free proxy)"

    async def run(
        self, 
        prompt: str, 
        business: Any,
        bypass_cache: bool = False,
        depth: str = "deep",
        target_website: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        AI Search evaluation using Tavily Search (max_results 20) + Gemini Synthesis.
        Check 1: Domain cited in Tavily source URLs.
        Check 2: Business named in Gemini synthesized Top 10 recommendations.
        """
        prompt = normalize_search_query(prompt)
        name = getattr(business, "business_name", None) or getattr(business, "name", "Business")
        loc = getattr(business, "location", None)
        if loc:
            city = loc.city or ""
            country = loc.country or "India"
            area = loc.area or ""
        else:
            city = getattr(business, "city", "") or ""
            country = getattr(business, "country", "India") or "India"
            area = getattr(business, "area", "") or ""

        website = target_website or getattr(business, "website", "") or ""
        target_domain = extract_clean_domain(website)
        signature_products = getattr(business, "signature_products", []) or []
        location_str = f"{city}, {country}".strip(", ")

        # 1. Check cache
        cached_data = None if bypass_cache else get_cache(self.channel_id, prompt, location_str)
        if cached_data is not None:
            synth_results = cached_data.get("results", [])
            snippets = cached_data.get("snippets", [])
            error = cached_data.get("error")
        else:
            # Step 1: Tavily Search (up to 20 results)
            tavily_res = await search_tavily(
                prompt=prompt,
                city=city,
                country=country
            )
            snippets = tavily_res.get("snippets", [])
            error = tavily_res.get("error")

            # Step 2: Gemini Synthesis
            synth_results = await synthesize_ai_search_results(
                prompt=prompt,
                location=location_str,
                search_snippets=snippets,
                business_name=name
            )

            # Cache results
            if synth_results or snippets:
                set_cache(
                    self.channel_id, 
                    prompt, 
                    location_str, 
                    {"results": synth_results, "snippets": snippets, "error": error}, 
                    ttl_hours=24
                )

        cited = False
        cited_rank: Optional[int] = None
        cited_url: Optional[str] = None

        # Check 1: Is domain or signature product present in Tavily source URLs?
        if (target_domain or signature_products) and snippets:
            from urllib.parse import urlparse
            for idx, snip in enumerate(snippets):
                snip_url = snip.get("url", "")
                snip_title = snip.get("title", "")
                cand_domain = extract_clean_domain(snip_url)
                parsed_snip = urlparse(snip_url)
                cand_path_norm = (parsed_snip.netloc + parsed_snip.path).lower().replace("-", "").replace("_", "")
                clean_snip_title = snip_title.lower().replace("-", "").replace("_", "").replace(" ", "")
                
                is_prod_url = False
                if signature_products:
                    from app.services.matcher import extract_distinctive_product_brand
                    for prod in signature_products:
                        short_prod = extract_distinctive_product_brand(prod)
                        if short_prod and len(short_prod) >= 4:
                            if short_prod in cand_path_norm or short_prod in clean_snip_title:
                                is_prod_url = True
                                break

                if (target_domain and cand_domain and (cand_domain == target_domain or cand_domain.endswith("." + target_domain))) or is_prod_url:
                    cited = True
                    cited_rank = idx + 1
                    cited_url = snip_url
                    break

        mentioned = False
        mention_rank: Optional[int] = None
        mention_url: Optional[str] = None
        competitors_detail: List[Dict[str, Any]] = []
        competitor_names: List[str] = []

        # Check 2: Pass snippets to Gemini and get ranked list of up to 10 businesses
        for idx, item in enumerate(synth_results):
            b_name = item.get("name", "")
            pos = item.get("rank", idx + 1)
            b_url = item.get("source_url", "")

            is_m, score, m_type, m_url = match_result(
                candidate_name=b_name,
                candidate_url=b_url,
                target_name=name,
                target_website=website,
                target_city=city,
                target_area=area,
                signature_products=signature_products
            )

            if is_m and not mentioned:
                mentioned = True
                mention_rank = pos
                mention_url = m_url or b_url
            else:
                if not is_directory_or_generic(b_name):
                    clean_name = b_name.split("-")[0].split("|")[0].strip()
                    competitors_detail.append({
                        "name": clean_name,
                        "rank": pos,
                        "rank_type": "ai_citation",
                        "source_url": b_url
                    })
                    if clean_name not in competitor_names:
                        competitor_names.append(clean_name)

        # Calculate final match status & rank
        found = cited or mentioned
        best_ranks = [r for r in [cited_rank, mention_rank] if r is not None]
        matched_rank = min(best_ranks) if best_ranks else None
        
        if found:
            rank_type = "ai_citation"
            matched_match_type = "domain" if cited else "name"
            matched_url = cited_url or mention_url
            bucket = "top_3" if (matched_rank and matched_rank <= 3) else "top_10"
        else:
            rank_type = "not_found"
            matched_match_type = None
            matched_url = None
            bucket = "not_in_top_50"

        return {
            "channel": self.channel_id,
            "prompt": prompt,
            "found": found,
            "rank": matched_rank,
            "bucket": bucket,
            "rank_type": rank_type,
            "match_type": matched_match_type,
            "matched_url": matched_url,
            "page_found": 1 if found else None,
            "pages_scanned": 1,
            "local_pack_rank": None,
            "cited": cited,
            "mentioned": mentioned,
            "matched_name": name if found else None,
            "match_score": 100.0 if cited else 90.0 if mentioned else None,
            "competitors": competitor_names[:3],
            "competitors_detail": competitors_detail[:15],
            "error": error
        }
