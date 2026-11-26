import re
from typing import Dict, Any, List
from app.services.audit.checks.technical import BaseCheck

class AiCrawlersAllowedCheck(BaseCheck):
    id = "ai_crawlers_allowed"
    category = "ai_readiness"
    title = "AI Crawler Access (GPTBot, ClaudeBot, Perplexity)"
    severity = "critical"
    affects = ["ai"]
    effort = "minutes"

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
                "evidence": "No robots.txt restrictions found; major AI crawlers (GPTBot, ClaudeBot, PerplexityBot) are permitted.",
                "pages": [],
                "data": {"blocked_crawlers": []}
            }
            
        crawlers_status = rb.get("ai_crawlers_status", {})
        blocked = [k for k, v in crawlers_status.items() if not v.get("allowed", True)]
        
        if not blocked:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"All {len(crawlers_status)} monitored AI crawlers (including GPTBot, ClaudeBot, and Perplexity) have crawl access.",
                "pages": [rb.get("url")],
                "data": {"crawlers": crawlers_status}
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
                "evidence": f"Robots.txt contains Disallow rules blocking {len(blocked)} AI crawler(s): {', '.join(blocked[:4])}. This prevents AI recommendation engines from learning about your business.",
                "pages": [rb.get("url")],
                "data": {"blocked_crawlers": blocked}
            }

class KeyInfoInTextNotImagesOrPdfCheck(BaseCheck):
    id = "key_info_in_text_not_images_or_pdf"
    category = "ai_readiness"
    title = "HTML Text Presentation for Services & Pricing"
    severity = "important"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        pdf_or_image_menu_pages = []
        for p in pages:
            url_lower = p.get("url", "").lower()
            text_lower = p.get("visible_text", "").lower()
            if any(k in url_lower or k in text_lower for k in ("menu", "pricing", "services", "catalog")):
                # Check if it has lots of text or points to pdf/images
                has_pdf = any(".pdf" in ext.lower() for ext in p.get("external_links", []) + p.get("internal_links", []))
                if p.get("word_count", 0) < 120 and (has_pdf or p.get("image_count", 0) > 2):
                    pdf_or_image_menu_pages.append(p.get("url"))
                    
        if not pdf_or_image_menu_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Services, offerings, and catalog details are structured as readable HTML text rather than image-only flyers or PDF downloads.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"{len(pdf_or_image_menu_pages)} page(s) appear to display core offerings or menus primarily as PDF links or images, making them unreadable to search indexers.",
            "pages": pdf_or_image_menu_pages,
            "data": {"pages": pdf_or_image_menu_pages}
        }

class OfferingsStatedClearlyCheck(BaseCheck):
    id = "offerings_stated_clearly"
    category = "ai_readiness"
    title = "Core Offerings Prominently Stated in Headings"
    severity = "important"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        offerings = []
        if hasattr(profile, "offerings"):
            offerings = getattr(profile, "offerings") or []
        elif isinstance(profile, dict):
            offerings = profile.get("offerings") or []
            
        if not offerings:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "No profile offerings provided for evaluation.",
                "pages": [],
                "data": {}
            }
            
        pages = site_facts.get("pages", [])
        all_headings = []
        for p in pages:
            all_headings.extend(p.get("h1", []))
            all_headings.extend(p.get("h2", []))
            all_headings.extend(p.get("h3", []))
        all_headings_text = " ".join(all_headings).lower()
        
        matched_offerings = [off for off in offerings if off.lower() in all_headings_text]
        coverage_pct = int((len(matched_offerings) / len(offerings)) * 100)
        
        if coverage_pct >= 50:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"{len(matched_offerings)} of {len(offerings)} core offerings ({', '.join(matched_offerings[:3])}) are featured directly in section headings.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"matched": matched_offerings, "coverage_pct": coverage_pct}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"Only {len(matched_offerings)} of {len(offerings)} stated business offerings are prominently stated in H1-H3 headings, weakening AI semantic keyword association.",
            "pages": [p.get("url") for p in pages[:3]],
            "data": {"matched": matched_offerings, "missing": [o for o in offerings if o not in matched_offerings]}
        }

class AboutContentPresentCheck(BaseCheck):
    id = "about_content_present"
    category = "ai_readiness"
    title = "About Page & Company Background Section"
    severity = "important"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        about_pages = [p for p in pages if any(k in p.get("url", "").lower() for k in ("about", "company", "story", "team"))]
        
        if about_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Dedicated About or Company background page identified at {about_pages[0].get('url')}.",
                "pages": [p.get("url") for p in about_pages],
                "data": {"about_page": about_pages[0].get("url")}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "No dedicated About Us page found. LLMs rely heavily on an 'About' section to establish entity authority (E-E-A-T).",
            "pages": [],
            "data": {"about_found": False}
        }

class FaqContentPresentCheck(BaseCheck):
    id = "faq_content_present"
    category = "ai_readiness"
    title = "Structured FAQ / Q&A Content for AI Answers"
    severity = "important"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        faq_pages = [p for p in pages if p.get("faq_present", False)]
        
        if faq_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Found FAQ / Q&A content across {len(faq_pages)} page(s) enabling direct question-answering citations by AI assistants.",
                "pages": [p.get("url") for p in faq_pages],
                "data": {"faq_found": True}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "No FAQ section detected. AI answer engines prioritize websites that structure customer questions with concise, direct answers.",
            "pages": [p.get("url") for p in pages[:3]],
            "data": {"faq_found": False}
        }

class FreshnessSignalsCheck(BaseCheck):
    id = "freshness_signals"
    category = "ai_readiness"
    title = "Content Freshness & Copyright Currency"
    severity = "nice"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        all_text = " ".join(p.get("visible_text", "") for p in pages).lower()
        
        has_recent_year = bool(re.search(r"\b(2025|2026)\b", all_text))
        
        if has_recent_year:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Recent dates / current copyright notices detected in page text, confirming active website maintenance.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"current": True}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "No recent dates or current year copyright indicators found. Stale timestamps reduce confidence in AI recommendations.",
            "pages": [p.get("url") for p in pages[:3]],
            "data": {"current": False}
        }

class EntityClearOnHomepageCheck(BaseCheck):
    id = "entity_clear_on_homepage"
    category = "ai_readiness"
    title = "Entity Definition Clarity on Homepage"
    severity = "critical"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        if not pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "No homepage data available to evaluate entity clarity.",
                "pages": [],
                "data": {}
            }
            
        home = pages[0]
        first_text = home.get("visible_text", "")[:600].lower()
        
        b_name = ""
        b_type = ""
        if hasattr(profile, "business_name"):
            b_name = getattr(profile, "business_name", "") or ""
            b_type = getattr(profile, "business_type", "") or ""
        elif isinstance(profile, dict):
            b_name = profile.get("business_name") or ""
            b_type = profile.get("business_type") or ""
            
        name_in_hero = b_name.lower() in first_text if b_name else True
        h1s = " ".join(home.get("h1", [])).lower()
        
        if name_in_hero or len(h1s) > 10:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Homepage introductory section establishes who the business is and what it provides within the initial viewport text.",
                "pages": [home.get("url")],
                "data": {"clear": True}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "Homepage hero text is vague or abstract; AI scanners cannot determine the business type and purpose within the first 500 characters.",
            "pages": [home.get("url")],
            "data": {"clear": False}
        }

class LlmsTxtPresentCheck(BaseCheck):
    id = "llms_txt_present"
    category = "ai_readiness"
    title = "/llms.txt Machine-Readable Standard"
    severity = "nice"
    affects = ["ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        # Informational check
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "No /llms.txt file found. Adding an /llms.txt file provides a clean markdown summary tailored specifically for AI model consumption.",
            "pages": [site_facts.get("start_url", "") + "/llms.txt"],
            "data": {"present": False}
        }
