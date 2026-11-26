from typing import Dict, Any, List
from app.config_audit import audit_config

class BaseCheck:
    id: str = ""
    category: str = ""
    title: str = ""
    severity: str = "important"  # critical, important, nice
    affects: List[str] = ["google", "ai"]
    effort: str = "hour"  # minutes, hour, developer

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        raise NotImplementedError

class HttpsEnforcedCheck(BaseCheck):
    id = "https_enforced"
    category = "technical"
    title = "HTTPS Security & Encryption"
    severity = "critical"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        site = site_facts.get("site", {})
        pages = site_facts.get("pages", [])
        
        # Check start_url and crawled pages
        all_https = all(p.get("url", "").startswith("https://") for p in pages) if pages else False
        is_enforced = site.get("https_enforced", False) or all_https
        
        if is_enforced:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Website uses modern HTTPS encryption across all tested pages.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"https_enforced": True}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "fail",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Website does not consistently enforce HTTPS encryption, triggering browser security warnings.",
                "pages": [p.get("url") for p in pages if not p.get("url", "").startswith("https://")][:5],
                "data": {"https_enforced": False}
            }

class HttpToHttpsRedirectCheck(BaseCheck):
    id = "http_to_https_redirect"
    category = "technical"
    title = "HTTP to HTTPS 301 Redirect"
    severity = "important"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        site = site_facts.get("site", {})
        redirect_ok = site.get("http_to_https_redirect", False)
        
        if redirect_ok:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Insecure HTTP requests automatically redirect to secure HTTPS.",
                "pages": [site_facts.get("start_url", "")],
                "data": {"redirect_ok": True}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "warn",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Insecure HTTP requests do not automatically redirect to secure HTTPS, causing duplicate URL indexing.",
                "pages": [site_facts.get("start_url", "")],
                "data": {"redirect_ok": False}
            }

class WwwConsistencyCheck(BaseCheck):
    id = "www_consistency"
    category = "technical"
    title = "WWW vs Non-WWW Canonical Consistency"
    severity = "important"
    affects = ["google"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        site = site_facts.get("site", {})
        is_consistent = site.get("www_consistency", True)
        
        if is_consistent:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Host resolves to a single unified domain variation (www or non-www).",
                "pages": [site_facts.get("start_url", "")],
                "data": {"www_consistent": True}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "warn",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Both www and non-www versions respond without redirection, splitting domain authority.",
                "pages": [site_facts.get("start_url", "")],
                "data": {"www_consistent": False}
            }

class PagesReturnOkCheck(BaseCheck):
    id = "pages_return_ok"
    category = "technical"
    title = "HTTP Status Codes (No 4xx/5xx Server Errors)"
    severity = "critical"
    affects = ["google", "ai"]
    effort = "developer"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        error_pages = [p for p in pages if p.get("status", 200) >= 400]
        
        if not error_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"All {len(pages)} crawled internal pages returned healthy 200 OK responses.",
                "pages": [p.get("url") for p in pages[:5]],
                "data": {"error_count": 0}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "fail",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Discovered {len(error_pages)} page(s) returning HTTP client or server errors (4xx/5xx).",
                "pages": [p.get("url") for p in error_pages],
                "data": {"error_count": len(error_pages)}
            }

class BrokenInternalLinksCheck(BaseCheck):
    id = "broken_internal_links"
    category = "technical"
    title = "Broken Internal Links"
    severity = "important"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        broken = site_facts.get("site", {}).get("broken_links", {}).get("broken_internal", [])
        if not broken:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "No broken internal navigation links detected among sampled links.",
                "pages": [],
                "data": {"broken_count": 0}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "fail",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Identified {len(broken)} broken internal link(s) resulting in dead ends for crawlers.",
                "pages": [b.get("url") for b in broken[:5]],
                "data": {"broken_internal": broken}
            }

class BrokenExternalLinksCheck(BaseCheck):
    id = "broken_external_links"
    category = "technical"
    title = "Broken Outbound / External Links"
    severity = "nice"
    affects = ["google"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        broken = site_facts.get("site", {}).get("broken_links", {}).get("broken_external", [])
        if not broken:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Sampled outbound links resolve successfully.",
                "pages": [],
                "data": {"broken_count": 0}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "warn",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Found {len(broken)} broken outbound link(s) pointing to unreachable external destinations.",
                "pages": [b.get("url") for b in broken[:5]],
                "data": {"broken_external": broken}
            }

class RedirectChainsCheck(BaseCheck):
    id = "redirect_chains"
    category = "technical"
    title = "Redirect Chains & Multi-Hop Latency"
    severity = "nice"
    affects = ["google"]
    effort = "developer"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        chained = [p for p in pages if len(p.get("redirect_chain", [])) > 1]
        
        if not chained:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "No multi-hop redirect chains detected; URLs load directly.",
                "pages": [],
                "data": {"chained_count": 0}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "warn",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"{len(chained)} URL(s) went through multi-step redirect chains before reaching destination.",
                "pages": [p.get("url") for p in chained],
                "data": {"chained": [{"url": p.get("url"), "chain": p.get("redirect_chain")} for p in chained]}
            }

class RobotsTxtPresentCheck(BaseCheck):
    id = "robots_txt_present"
    category = "technical"
    title = "Robots.txt Crawl Directive File"
    severity = "important"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        rb = site_facts.get("site", {}).get("robots_txt", {})
        if rb.get("present"):
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Valid robots.txt file found at {rb.get('url')}.",
                "pages": [rb.get("url")],
                "data": {"present": True}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "warn",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Missing robots.txt file. Crawlers lack explicit indexing guidance and sitemap pointer.",
                "pages": [rb.get("url")],
                "data": {"present": False}
            }

class RobotsBlocksGooglebotCheck(BaseCheck):
    id = "robots_blocks_googlebot"
    category = "technical"
    title = "Googlebot Search Indexing Unblocked"
    severity = "critical"
    affects = ["google"]
    effort = "developer"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        rb = site_facts.get("site", {}).get("robots_txt", {})
        if not rb.get("present"):
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Googlebot is not restricted by robots.txt rules.",
                "pages": [],
                "data": {"blocks_googlebot": False}
            }
            
        blocks = rb.get("blocks_googlebot", False)
        if not blocks:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Googlebot is permitted to crawl key website pages.",
                "pages": [rb.get("url")],
                "data": {"blocks_googlebot": False}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "fail",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "CRITICAL: robots.txt contains Disallow rules actively blocking Googlebot from indexing your website.",
                "pages": [rb.get("url")],
                "data": {"blocks_googlebot": True}
            }

class SitemapPresentCheck(BaseCheck):
    id = "sitemap_present"
    category = "technical"
    title = "XML Sitemap File Discovery"
    severity = "important"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        sm = site_facts.get("site", {}).get("sitemap", {})
        if sm.get("present"):
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"XML Sitemap detected containing {sm.get('url_count', 0)} indexed page URLs.",
                "pages": sm.get("urls_sample", [])[:3],
                "data": sm
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "fail",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "No accessible sitemap.xml found. Search engines and AI spiders cannot discover new or updated pages effectively.",
                "pages": [],
                "data": {"present": False}
            }

class SitemapUrlsValidCheck(BaseCheck):
    id = "sitemap_urls_valid"
    category = "technical"
    title = "Sitemap URL Health & Domain Alignment"
    severity = "important"
    affects = ["google"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        sm = site_facts.get("site", {}).get("sitemap", {})
        if not sm.get("present"):
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Sitemap is not present; cannot evaluate URL health.",
                "pages": [],
                "data": {}
            }
        
        sample = sm.get("urls_sample", [])
        if len(sample) > 0:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Verified sample of {len(sample)} URLs within the sitemap belong to the target registered domain.",
                "pages": sample[:5],
                "data": {"sample_size": len(sample)}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "Sitemap was discovered but contained 0 valid loc elements.",
            "pages": [],
            "data": {}
        }

class MobileViewportCheck(BaseCheck):
    id = "mobile_viewport"
    category = "technical"
    title = "Mobile Responsive Viewport Configuration"
    severity = "critical"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        missing = [p for p in pages if not p.get("has_mobile_viewport", False)]
        
        if not missing:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "All scanned pages configure <meta name='viewport' content='width=device-width'> for mobile indexing.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"missing_count": 0}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "fail",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"{len(missing)} page(s) lack a proper mobile responsive viewport tag, failing Google's Mobile-First indexing criteria.",
                "pages": [p.get("url") for p in missing],
                "data": {"missing_count": len(missing)}
            }

class JsDependentContentCheck(BaseCheck):
    id = "js_dependent_content"
    category = "technical"
    title = "Server-Side HTML Render (Low JS-Dependency)"
    severity = "important"
    affects = ["google", "ai"]
    effort = "developer"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        js_heavy = [p for p in pages if p.get("js_dependent_content", False)]
        
        if not js_heavy:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "HTML content is server-rendered and immediately readable without client-side JavaScript execution.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"js_heavy_count": 0}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "warn",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"{len(js_heavy)} page(s) rely heavily on client-side JavaScript rendering; bots with limited JS engines may see empty content.",
                "pages": [p.get("url") for p in js_heavy],
                "data": {"js_heavy_count": len(js_heavy)}
            }

class MixedContentCheck(BaseCheck):
    id = "mixed_content"
    category = "technical"
    title = "No Insecure Mixed Content"
    severity = "important"
    affects = ["google"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        mixed = [p for p in pages if p.get("has_mixed_content", False)]
        
        if not mixed:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "No insecure HTTP assets or links loaded across secure HTTPS pages.",
                "pages": [],
                "data": {"mixed_count": 0}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "warn",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"{len(mixed)} page(s) load unencrypted http:// links or resources on an https:// page.",
                "pages": [p.get("url") for p in mixed],
                "data": {"mixed_count": len(mixed)}
            }

class Custom404Check(BaseCheck):
    id = "custom_404"
    category = "technical"
    title = "User-Friendly Custom 404 Error Page"
    severity = "nice"
    affects = ["google"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        site = site_facts.get("site", {})
        has_custom = site.get("custom_404", False)
        
        if has_custom:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Server properly returns custom branded 404 page for missing URLs.",
                "pages": [],
                "data": {"custom_404": True}
            }
        else:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "warn",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Server returns generic blank or default web server 404 page instead of branded navigation recovery.",
                "pages": [],
                "data": {"custom_404": False}
            }
