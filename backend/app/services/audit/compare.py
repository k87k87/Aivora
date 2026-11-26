from typing import Dict, Any, List, Optional

def compare_audits(current_audit: Dict[str, Any], previous_audit: Dict[str, Any]) -> Dict[str, Any]:
    """
    Compares two audits to produce score deltas and classification of:
    - Fixed issues (failed/warn in previous -> passed in current)
    - New issues (passed in previous -> failed/warn in current)
    - Unchanged issues
    """
    curr_scores = current_audit.get("scores") or {}
    prev_scores = previous_audit.get("scores") or {}

    curr_overall = curr_scores.get("overall", 0)
    prev_overall = prev_scores.get("overall", 0)
    overall_delta = curr_overall - prev_overall

    # Compare categories
    prev_cat_map = {c.get("category"): c.get("score", 0) for c in prev_scores.get("categories", [])}
    category_deltas = []
    for c in curr_scores.get("categories", []):
        cat_id = c.get("category")
        c_score = c.get("score", 0)
        p_score = prev_cat_map.get(cat_id, c_score)
        category_deltas.append({
            "category": cat_id,
            "current_score": c_score,
            "previous_score": p_score,
            "delta": c_score - p_score
        })

    # Compare findings
    prev_findings_map = {f.get("id"): f.get("status") for f in previous_audit.get("findings", [])}
    curr_findings = current_audit.get("findings", [])

    fixed_findings = []
    new_findings = []
    unchanged_findings = []

    for f in curr_findings:
        f_id = f.get("id")
        curr_status = f.get("status")
        prev_status = prev_findings_map.get(f_id)

        if prev_status in ("fail", "warn") and curr_status == "pass":
            fixed_findings.append(f)
        elif prev_status == "pass" and curr_status in ("fail", "warn"):
            new_findings.append(f)
        else:
            unchanged_findings.append(f)

    return {
        "current_audit_id": current_audit.get("id"),
        "previous_audit_id": previous_audit.get("id"),
        "overall_delta": overall_delta,
        "current_overall_score": curr_overall,
        "previous_overall_score": prev_overall,
        "current_score": curr_overall,
        "previous_score": prev_overall,
        "category_deltas": category_deltas,
        "fixed_count": len(fixed_findings),
        "new_issues_count": len(new_findings),
        "fixed_findings": fixed_findings,
        "new_findings": new_findings,
        "unchanged_findings": unchanged_findings
    }
