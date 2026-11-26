import json
import logging
from typing import Dict, Any, List, Optional
from app.channels.base import ChannelAdapter
from app.services.serper import fetch_serper_page
from app.services.matcher import match_result, is_directory_or_generic, extract_clean_domain, normalize_search_query
from app.db import get_cache, set_cache
from app.config import settings

logger = logging.getLogger(__name__)

class GoogleSerperChannel(ChannelAdapter):
    channel_id = "google"
    channel_name = "Google Search"

    async def run(
        self, 
        prompt: str, 
        business: Any,
        bypass_cache: bool = False,
        depth: str = "deep",
        target_website: Optional[str] = None
    ) -> Dict[str, Any]:
        """
        Deep Google Search channel with sequential pagination (1..5), 
        places local pack extraction, domain matching, and bucket classification.
        """
        prompt = normalize_search_query(prompt)

        # Resolve target business attributes (supports both BusinessProfile and BusinessInput)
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
        signature_products = getattr(business, "signature_products", []) or []
        location_str = f"{city}, {country}".strip(", ")
        country_code = getattr(business, "country_code", "in") or "in"

        max_pages = 1 if depth == "quick" else 5
        competitors_detail: List[Dict[str, Any]] = []
        competitor_names: List[str] = []

        found = False
        matched_rank = None
        matched_type = None
        matched_match_type = None
        matched_url_result = None
        page_found = None
        local_pack_rank = None
        pages_scanned = 0
        error = None
        cumulative_organic = 0

        for page in range(1, max_pages + 1):
            pages_scanned = page
            
            # Check cache per page
            cached_data = None if bypass_cache else get_cache(self.channel_id, prompt, location_str, page=page)
            if cached_data is not None:
                serper_res = cached_data
            else:
                serper_res = await fetch_serper_page(
                    prompt=prompt,
                    country_code=country_code,
                    city=city,
                    country=country,
                    page=page
                )
                if not serper_res.get("error"):
                    set_cache(self.channel_id, prompt, location_str, serper_res, ttl_hours=24, page=page)

            # Check fatal quota / auth error
            if serper_res.get("error"):
                error = serper_res["error"]
                status_code = serper_res.get("status_code", 500)
                if status_code in (401, 403, 429):
                    logger.warning(f"Serper halted on prompt '{prompt}' due to HTTP {status_code}: {error}")
                    break

            places = serper_res.get("places", [])
            organic = serper_res.get("organic", [])

            # Process Local Pack Places on page 1
            if page == 1 and places:
                for idx, p in enumerate(places):
                    title = p.get("title", "")
                    pos = p.get("position", idx + 1)
                    p_url = p.get("website") or p.get("cid") or ""

                    is_m, score, m_type, m_url = match_result(
                        candidate_name=title,
                        candidate_url=p_url,
                        target_name=name,
                        target_website=website,
                        target_city=city,
                        target_area=area,
                        signature_products=signature_products
                    )
                    if is_m and local_pack_rank is None:
                        local_pack_rank = pos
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

            # Process Organic Search Results
            for idx, o in enumerate(organic):
                cumulative_organic += 1
                title = o.get("title", "")
                link = o.get("link", "")
                pos = o.get("position", idx + 1)
                abs_rank = (page - 1) * 10 + pos

                snippet = o.get("snippet", "")

                is_m, score, m_type, m_url = match_result(
                    candidate_name=title,
                    candidate_url=link,
                    target_name=name,
                    target_website=website,
                    target_city=city,
                    target_area=area,
                    candidate_snippet=snippet,
                    signature_products=signature_products
                )

                if m_type == "third_party":
                    # Information only, does not count as own website rank
                    continue

                if is_m:
                    found = True
                    matched_rank = abs_rank
                    matched_type = "organic"
                    matched_match_type = m_type
                    matched_url_result = m_url or link
                    page_found = page
                    break  # Stop checking remaining organic on this page
                else:
                    if not is_directory_or_generic(title):
                        clean_title = title.split("-")[0].split("|")[0].strip()
                        competitors_detail.append({
                            "name": clean_title,
                            "rank": abs_rank,
                            "rank_type": "organic",
                            "source_url": link
                        })
                        if clean_title not in competitor_names:
                            competitor_names.append(clean_title)

            # Stop paging early if found on this page!
            if found:
                break
            if not organic:
                break

        # If not found in organic but found in Google Local Pack
        if not found and local_pack_rank is not None:
            found = True
            matched_rank = local_pack_rank
            matched_type = "local_pack"
            matched_match_type = "name"
            page_found = 1

        # Classify Result Bucket
        if found and matched_rank is not None:
            if matched_rank <= 3:
                bucket = "top_3"
            elif matched_rank <= 10:
                bucket = "top_10"
            else:
                bucket = "top_11_50"
        else:
            bucket = "not_in_top_10" if depth == "quick" else "not_in_top_50"

        return {
            "channel": self.channel_id,
            "prompt": prompt,
            "found": found,
            "rank": matched_rank,
            "bucket": bucket,
            "rank_type": matched_type or "not_found",
            "match_type": matched_match_type,
            "matched_url": matched_url_result,
            "page_found": page_found,
            "pages_scanned": pages_scanned,
            "local_pack_rank": local_pack_rank,
            "cited": False,
            "mentioned": False,
            "matched_name": name if found else None,
            "match_score": 100.0 if matched_match_type == "domain" else 90.0 if found else None,
            "competitors": competitor_names[:3],
            "competitors_detail": competitors_detail[:25],
            "error": error
        }
