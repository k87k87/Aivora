from typing import List, Dict, Any, Optional
from app.config_audit import audit_config

def calculate_audit_scores(
    findings: List[Dict[str, Any]],
    run_summary: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Computes category scores, overall weighted score, and coverage.
    Computes priority_score for each failing or warning finding.
    """
    severity_weights = audit_config.SEVERITY_WEIGHTS
    category_weights = audit_config.CATEGORY_WEIGHTS
    
    # 1. Group findings by category
    cats_data: Dict[str, List[Dict[str, Any]]] = {}
    total_applicable_checks = 0
    total_evaluated_checks = 0

    for f in findings:
        cat = f.get("category", "technical")
        cats_data.setdefault(cat, []).append(f)
        status = f.get("status", "unknown")
        
        if status != "not_applicable":
            total_applicable_checks += 1
            if status != "unknown":
                total_evaluated_checks += 1

    # 2. Score each category
    category_scores: List[Dict[str, Any]] = []
    overall_numerator = 0.0
    overall_denominator = 0.0

    for cat_id, cat_findings in cats_data.items():
        cat_num = 0.0
        cat_den = 0.0
        passed_count = 0
        failed_count = 0
        warn_count = 0
        unknown_count = 0
        na_count = 0

        for f in cat_findings:
            st = f.get("status", "unknown")
            sev = f.get("severity", "important")
            w = severity_weights.get(sev, 1.0)
            
            if st == "pass":
                cat_num += 1.0 * w
                cat_den += 1.0 * w
                passed_count += 1
            elif st == "warn":
                cat_num += 0.5 * w
                cat_den += 1.0 * w
                warn_count += 1
            elif st == "fail":
                cat_num += 0.0 * w
                cat_den += 1.0 * w
                failed_count += 1
            elif st == "unknown":
                unknown_count += 1
            elif st == "not_applicable":
                na_count += 1

        cat_score = int(round((cat_num / cat_den) * 100)) if cat_den > 0 else 0
        c_weight = category_weights.get(cat_id, 0.15)
        
        # Only aggregate applicable categories that had evaluated checks
        if cat_den > 0:
            overall_numerator += cat_score * c_weight
            overall_denominator += c_weight

        category_scores.append({
            "category": cat_id,
            "score": cat_score,
            "weight": c_weight,
            "passed": passed_count,
            "failed": failed_count,
            "warn": warn_count,
            "unknown": unknown_count,
            "not_applicable": na_count,
            "total_checks": len(cat_findings)
        })

    # Sort categories in standard logical progression
    category_order = ["technical", "onpage", "local", "structured", "ai_readiness"]
    category_scores.sort(key=lambda cs: category_order.index(cs["category"]) if cs["category"] in category_order else 999)

    overall_score = int(round(overall_numerator / overall_denominator)) if overall_denominator > 0 else 0
    coverage_pct = int(round((total_evaluated_checks / max(total_applicable_checks, 1)) * 100))

    # 3. Calculate priority_score for each finding
    # priority_score = severity weight * (1 + share of weakest channel) * (1 + missed prompts count)
    weakest_channel_bonus = 0.0
    missed_prompts_count = 0

    if run_summary:
        channels_summary = run_summary.get("channels", {})
        if channels_summary:
            scores = [cs.get("visibility_score", 0.0) for cs in channels_summary.values() if isinstance(cs, dict)]
            if scores:
                min_score = min(scores)
                # If weakest channel visibility is low (e.g. 0-30%), give up to 0.5 bonus
                weakest_channel_bonus = max(0.0, (100.0 - min_score) / 200.0)
        missed_prompts_count = run_summary.get("total_prompts", 0) - run_summary.get("found_prompts", 0)

    for f in findings:
        st = f.get("status")
        if st in ("fail", "warn"):
            sev = f.get("severity", "important")
            w = severity_weights.get(sev, 1.0)
            status_mult = 1.0 if st == "fail" else 0.6
            
            # Channel relevance multiplier
            affects = f.get("affects", ["google", "ai"])
            channel_mult = 1.0 + (weakest_channel_bonus if len(affects) > 0 else 0.0)
            
            # Missed prompts multiplier (scaled conservatively)
            prompt_mult = 1.0 + min(1.0, (missed_prompts_count / 20.0))
            
            p_score = round(w * status_mult * channel_mult * prompt_mult * 10.0, 1)
            f["priority_score"] = p_score
        else:
            f["priority_score"] = 0.0

    # Sort findings by priority_score descending
    findings.sort(key=lambda x: (x.get("priority_score", 0.0), x.get("severity") == "critical"), reverse=True)

    return {
        "overall": overall_score,
        "coverage": coverage_pct,
        "total_checks": len(findings),
        "evaluated_checks": total_evaluated_checks,
        "applicable_checks": total_applicable_checks,
        "categories": category_scores
    }
