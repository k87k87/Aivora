from typing import Dict, Any, List
from app.services.audit.checks.technical import BaseCheck

class PerformanceScoreCheck(BaseCheck):
    id = "performance_score"
    category = "speed"
    title = "Google Lighthouse Mobile Performance Score"
    severity = "important"
    affects = ["google"]
    effort = "developer"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        ps = site_facts.get("pagespeed", {})
        if not ps or not ps.get("configured"):
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": ps.get("reason", "Google PageSpeed API not configured; set PAGESPEED_API_KEY in backend/.env."),
                "pages": [],
                "data": {"configured": False}
            }
        if ps.get("status") != "success" or not ps.get("mobile"):
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": ps.get("reason", "PageSpeed test was unavailable."),
                "pages": [],
                "data": {"configured": True}
            }
            
        score = ps["mobile"].get("score", 0)
        status = "pass" if score >= 85 else ("warn" if score >= 50 else "fail")
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": status,
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"Mobile Lighthouse Performance score is {score}/100.",
            "pages": [site_facts.get("start_url", "")],
            "data": {"score": score, "mobile": ps["mobile"]}
        }

class LcpCheck(BaseCheck):
    id = "lcp"
    category = "speed"
    title = "Largest Contentful Paint (LCP) Load Speed"
    severity = "important"
    affects = ["google"]
    effort = "developer"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        ps = site_facts.get("pagespeed", {})
        if not ps or not ps.get("configured") or ps.get("status") != "success" or not ps.get("mobile"):
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": ps.get("reason", "PageSpeed not configured."),
                "pages": [],
                "data": {}
            }
        lcp = ps["mobile"].get("lcp", "N/A")
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "pass" if "s" in lcp and float(lcp.replace("s", "").strip()) <= 2.5 else "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"Measured Largest Contentful Paint (LCP) on mobile: {lcp} (Target: <= 2.5s).",
            "pages": [site_facts.get("start_url", "")],
            "data": {"lcp": lcp}
        }

class ClsCheck(BaseCheck):
    id = "cls"
    category = "speed"
    title = "Cumulative Layout Shift (CLS) Visual Stability"
    severity = "important"
    affects = ["google"]
    effort = "developer"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        ps = site_facts.get("pagespeed", {})
        if not ps or not ps.get("configured") or ps.get("status") != "success" or not ps.get("mobile"):
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": ps.get("reason", "PageSpeed not configured."),
                "pages": [],
                "data": {}
            }
        cls_val = ps["mobile"].get("cls", "N/A")
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "pass" if cls_val != "N/A" and float(cls_val) <= 0.1 else "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"Measured Cumulative Layout Shift (CLS): {cls_val} (Target: <= 0.1).",
            "pages": [site_facts.get("start_url", "")],
            "data": {"cls": cls_val}
        }

class TbtOrInpCheck(BaseCheck):
    id = "tbt_or_inp"
    category = "speed"
    title = "Total Blocking Time / Main Thread Responsiveness"
    severity = "nice"
    affects = ["google"]
    effort = "developer"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        ps = site_facts.get("pagespeed", {})
        if not ps or not ps.get("configured") or ps.get("status") != "success" or not ps.get("mobile"):
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": ps.get("reason", "PageSpeed not configured."),
                "pages": [],
                "data": {}
            }
        tbt = ps["mobile"].get("tbt", "N/A")
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "pass" if "ms" in tbt and int(tbt.replace("ms", "").replace(",", "").strip()) <= 200 else "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"Total Blocking Time (TBT) on mobile: {tbt} (Target: <= 200ms).",
            "pages": [site_facts.get("start_url", "")],
            "data": {"tbt": tbt}
        }
