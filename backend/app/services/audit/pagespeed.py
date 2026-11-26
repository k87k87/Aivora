import logging
from typing import Dict, Any, Optional
import httpx
from app.config_audit import audit_config

logger = logging.getLogger(__name__)

async def run_pagespeed_audit(url: str) -> Dict[str, Any]:
    """
    Fetch Google PageSpeed Insights API for Mobile and Desktop.
    If PAGESPEED_API_KEY is not configured, returns clean 'not configured' state.
    """
    if not audit_config.has_pagespeed():
        return {
            "configured": False,
            "status": "not_configured",
            "reason": "Google PageSpeed API key not configured in backend/.env (PAGESPEED_API_KEY).",
            "mobile": None,
            "desktop": None
        }

    key = audit_config.PAGESPEED_API_KEY
    endpoint = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed"

    async def fetch_strategy(strategy: str) -> Optional[Dict[str, Any]]:
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                resp = await client.get(
                    endpoint,
                    params={
                        "url": url,
                        "strategy": strategy,
                        "key": key,
                        "category": "performance"
                    }
                )
                if resp.status_code == 200:
                    data = resp.json()
                    lighthouse = data.get("lighthouseResult", {})
                    cats = lighthouse.get("categories", {})
                    perf = cats.get("performance", {})
                    score = int((perf.get("score") or 0) * 100)
                    
                    audits = lighthouse.get("audits", {})
                    lcp = audits.get("largest-contentful-paint", {}).get("displayValue", "N/A")
                    cls = audits.get("cumulative-layout-shift", {}).get("displayValue", "N/A")
                    tbt = audits.get("total-blocking-time", {}).get("displayValue", "N/A")
                    
                    # Extract top opportunities
                    opps = []
                    for k, item in audits.items():
                        if item.get("details", {}).get("type") == "opportunity":
                            savings = item.get("details", {}).get("overallSavingsMs", 0)
                            if savings and savings > 100:
                                opps.append({
                                    "title": item.get("title", k),
                                    "description": item.get("description", ""),
                                    "savings_ms": savings
                                })
                    opps.sort(key=lambda x: x["savings_ms"], reverse=True)

                    return {
                        "score": score,
                        "lcp": lcp,
                        "cls": cls,
                        "tbt": tbt,
                        "opportunities": opps[:4]
                    }
                else:
                    logger.warning(f"PageSpeed error for {strategy}: HTTP {resp.status_code}")
                    return None
        except Exception as e:
            logger.warning(f"PageSpeed request failed for {strategy}: {e}")
            return None

    mobile_res = await fetch_strategy("mobile")
    desktop_res = await fetch_strategy("desktop")

    if mobile_res or desktop_res:
        return {
            "configured": True,
            "status": "success",
            "reason": None,
            "mobile": mobile_res,
            "desktop": desktop_res
        }
    else:
        return {
            "configured": True,
            "status": "unavailable",
            "reason": "Google PageSpeed Insights could not analyze this URL (may be rate-limited or site unreachable from Google servers).",
            "mobile": None,
            "desktop": None
        }
