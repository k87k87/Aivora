from typing import List, Dict, Any, Optional
from collections import defaultdict

def calculate_scoring_summary(
    results: List[Dict[str, Any]], 
    channels: List[str]
) -> Dict[str, Any]:
    """
    Computes overall and per-channel visibility score, average rank,
    top competitors, and category breakdowns.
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
                "average_rank": None,
                "found_count": 0,
                "total_count": 0,
                "top_competitors": [],
                "category_scores": {}
            }
            continue

        found_ch = 0
        ranks_ch: List[int] = []
        comp_counter_ch: Dict[str, Dict[str, Any]] = defaultdict(lambda: {"count": 0, "best_rank": 999})
        cat_stats: Dict[str, Dict[str, int]] = defaultdict(lambda: {"found": 0, "total": 0})

        for item in items:
            cat = item.get("category", "generic") or "generic"
            cat_stats[cat]["total"] += 1
            
            if item.get("found"):
                found_ch += 1
                cat_stats[cat]["found"] += 1
                if item.get("rank") is not None and isinstance(item.get("rank"), int):
                    ranks_ch.append(item["rank"])

            # Detail competitors
            comps_detail = item.get("competitors_detail", [])
            if comps_detail:
                for cd in comps_detail:
                    cname = cd.get("name", "").strip()
                    crank = cd.get("rank", 999)
                    if cname:
                        comp_counter_ch[cname]["count"] += 1
                        comp_counter_ch[cname]["best_rank"] = min(comp_counter_ch[cname]["best_rank"], crank)
            else:
                for c in item.get("competitors", []):
                    if c and isinstance(c, str):
                        cname = c.strip()
                        if cname:
                            comp_counter_ch[cname]["count"] += 1

        vis_score_ch = round((found_ch / total_ch) * 100.0, 1) if total_ch > 0 else 0.0
        avg_rank_ch = round(sum(ranks_ch) / len(ranks_ch), 1) if ranks_ch else None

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
            "average_rank": avg_rank_ch,
            "found_count": found_ch,
            "total_count": total_ch,
            "top_competitors": sorted_comps_ch,
            "category_scores": cat_scores
        }

    overall_vis_score = round((overall_found / total_results) * 100.0, 1) if total_results > 0 else 0.0
    overall_avg_rank = round(sum(overall_ranks) / len(overall_ranks), 1) if overall_ranks else None

    # Top competitors overall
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
