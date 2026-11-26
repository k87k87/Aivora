from typing import List, Dict, Any, Optional
from collections import defaultdict
from app.services.matcher import extract_clean_domain

def calculate_scoring_summary(
    results: List[Dict[str, Any]], 
    channels: List[str]
) -> Dict[str, Any]:
    """
    Computes overall and per-channel visibility score, top_3_rate, top_10_rate,
    top_50_rate, local_pack_rate, average_rank, best_page, top competitors, and category breakdowns.
    """
    total_results = len(results)
    if total_results == 0:
        return {
            "overall_visibility_score": 0.0,
            "total_prompts": 0,
            "found_prompts": 0,
            "average_rank": None,
            "channels": {},
            "top_competitors_overall": []
        }

    overall_found = 0
    overall_ranks: List[int] = []
    competitor_counter_overall: Dict[str, Dict[str, Any]] = defaultdict(lambda: {"count": 0, "best_rank": 999})

    # Group by channel
    channel_groups: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for r in results:
        ch = r.get("channel", "unknown")
        channel_groups[ch].append(r)
        
        # Overall tracking
        if r.get("found"):
            overall_found += 1
            if r.get("rank") is not None and isinstance(r.get("rank"), int):
                overall_ranks.append(r["rank"])

        # Track competitors appearing when target wasn't #1 or wasn't found
        comps = r.get("competitors", [])
        for c in comps:
            if not c or not isinstance(c, str):
                continue
            clean_c = c.strip()
            if clean_c:
                data = competitor_counter_overall[clean_c]
                data["count"] += 1

    channel_summaries: Dict[str, Any] = {}
    
    # Process each channel
    for ch in channels:
        items = channel_groups.get(ch, [])
        total_ch = len(items)
        if total_ch == 0:
            channel_summaries[ch] = {
                "channel": ch,
                "channel_name": "Google Search" if ch == "google" else "AI Search (free proxy)",
                "visibility_score": 0.0,
                "top_3_rate": 0.0,
                "top_10_rate": 0.0,
                "top_50_rate": 0.0,
                "local_pack_rate": 0.0,
                "average_rank": None,
                "best_page": None,
                "found_count": 0,
                "total_count": 0,
                "top_competitors": [],
                "category_scores": {}
            }
            continue

        found_ch = 0
        top_3_count = 0
        top_10_count = 0
        top_50_count = 0
        local_pack_count = 0
        ranks_ch: List[int] = []
        pages_found_ch: List[int] = []
        comp_counter_ch: Dict[str, Dict[str, Any]] = defaultdict(lambda: {"count": 0, "best_rank": 999})
        cat_stats: Dict[str, Dict[str, int]] = defaultdict(lambda: {"found": 0, "total": 0})

        for item in items:
            cat = item.get("category", "generic") or "generic"
            cat_stats[cat]["total"] += 1
            
            rank = item.get("rank")
            is_found = bool(item.get("found"))
            page_found = item.get("page_found")
            local_pack_rank = item.get("local_pack_rank")

            if local_pack_rank is not None:
                local_pack_count += 1

            if is_found and rank is not None and isinstance(rank, int):
                found_ch += 1
                cat_stats[cat]["found"] += 1
                ranks_ch.append(rank)
                if page_found and isinstance(page_found, int):
                    pages_found_ch.append(page_found)

                if rank <= 3:
                    top_3_count += 1
                if rank <= 10:
                    top_10_count += 1
                if rank <= 50:
                    top_50_count += 1

            # Detail competitors
            comps_detail = item.get("competitors_detail", [])
            if comps_detail:
                for cd in comps_detail:
                    cname = cd.get("name", "").strip()
                    crank = cd.get("rank", 999)
                    curl = cd.get("source_url")
                    label = cname
                    if curl:
                        cdom = extract_clean_domain(curl)
                        if cdom and cdom not in cname.lower():
                            label = f"{cname} ({cdom})"
                    if label:
                        comp_counter_ch[label]["count"] += 1
                        comp_counter_ch[label]["best_rank"] = min(comp_counter_ch[label]["best_rank"], crank)
            else:
                for c in item.get("competitors", []):
                    if c and isinstance(c, str):
                        cname = c.strip()
                        if cname:
                            comp_counter_ch[cname]["count"] += 1

        vis_score_ch = round((found_ch / total_ch) * 100.0, 1) if total_ch > 0 else 0.0
        t3_rate = round((top_3_count / total_ch) * 100.0, 1) if total_ch > 0 else 0.0
        t10_rate = round((top_10_count / total_ch) * 100.0, 1) if total_ch > 0 else 0.0
        t50_rate = round((top_50_count / total_ch) * 100.0, 1) if total_ch > 0 else 0.0
        lp_rate = round((local_pack_count / total_ch) * 100.0, 1) if total_ch > 0 else 0.0
        avg_rank_ch = round(sum(ranks_ch) / len(ranks_ch), 1) if ranks_ch else None
        best_page_ch = min(pages_found_ch) if pages_found_ch else None

        # Sorted top competitors for channel
        sorted_comps_ch = sorted(
            [{"name": k, "count": v["count"], "best_rank": v["best_rank"] if v["best_rank"] != 999 else 1} 
             for k, v in comp_counter_ch.items()],
            key=lambda x: (-x["count"], x["best_rank"])
        )[:8]

        # Category scores
        cat_scores: Dict[str, float] = {}
        for cname, cdata in cat_stats.items():
            if cdata["total"] > 0:
                cat_scores[cname] = round((cdata["found"] / cdata["total"]) * 100.0, 1)

        channel_summaries[ch] = {
            "channel": ch,
            "channel_name": "Google Search" if ch == "google" else "AI Search (free proxy)",
            "visibility_score": vis_score_ch,
            "top_3_rate": t3_rate,
            "top_10_rate": t10_rate,
            "top_50_rate": t50_rate,
            "local_pack_rate": lp_rate,
            "average_rank": avg_rank_ch,
            "best_page": best_page_ch,
            "found_count": found_ch,
            "total_count": total_ch,
            "top_competitors": sorted_comps_ch,
            "category_scores": cat_scores
        }

    overall_vis_score = round((overall_found / total_results) * 100.0, 1) if total_results > 0 else 0.0
    overall_avg_rank = round(sum(overall_ranks) / len(overall_ranks), 1) if overall_ranks else None

    sorted_comps_overall = sorted(
        [{"name": k, "count": v["count"], "best_rank": v["best_rank"] if v["best_rank"] != 999 else 1} 
         for k, v in competitor_counter_overall.items()],
        key=lambda x: -x["count"]
    )[:10]

    return {
        "overall_visibility_score": overall_vis_score,
        "total_prompts": total_results,
        "found_prompts": overall_found,
        "average_rank": overall_avg_rank,
        "channels": channel_summaries,
        "top_competitors_overall": sorted_comps_overall
    }
