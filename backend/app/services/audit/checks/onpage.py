from typing import Dict, Any, List
from app.config_audit import audit_config
from app.services.audit.checks.technical import BaseCheck

class TitlePresentCheck(BaseCheck):
    id = "title_present"
    category = "onpage"
    title = "HTML <title> Tag Existence"
    severity = "critical"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        missing = [p for p in pages if not p.get("title", "").strip()]
        if not missing:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"All {len(pages)} crawled pages have an HTML title tag defined.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"missing_count": 0}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "fail",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"{len(missing)} page(s) are missing an HTML title tag, leaving search results without a primary clickable headline.",
            "pages": [p.get("url") for p in missing],
            "data": {"missing_count": len(missing)}
        }

class TitleLengthCheck(BaseCheck):
    id = "title_length"
    category = "onpage"
    title = "Title Tag Length Optimization"
    severity = "important"
    affects = ["google"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        invalid = []
        for p in pages:
            t = p.get("title", "").strip()
            if t and (len(t) < audit_config.TITLE_MIN_CHARS or len(t) > audit_config.TITLE_MAX_CHARS):
                invalid.append((p.get("url"), len(t), t))
                
        if not invalid:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"All page titles conform to optimal display length ({audit_config.TITLE_MIN_CHARS}-{audit_config.TITLE_MAX_CHARS} characters).",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"invalid_count": 0}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"{len(invalid)} page(s) have title lengths outside the recommended range ({audit_config.TITLE_MIN_CHARS}-{audit_config.TITLE_MAX_CHARS} chars), causing truncation in SERPs.",
            "pages": [item[0] for item in invalid[:5]],
            "data": {"invalid_titles": [{"url": i[0], "length": i[1], "title": i[2]} for i in invalid[:5]]}
        }

class TitleUniqueCheck(BaseCheck):
    id = "title_unique"
    category = "onpage"
    title = "Unique Title Tags Across Pages"
    severity = "important"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        dupes = site_facts.get("site", {}).get("duplicate_titles", {})
        if not dupes:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Every crawled page features a unique, distinct page title.",
                "pages": [],
                "data": {"duplicate_count": 0}
            }
        affected_urls = []
        for urls in dupes.values():
            affected_urls.extend(urls)
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "fail",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"Found {len(dupes)} duplicate title tag(s) shared across multiple pages, confusing search indexers.",
            "pages": affected_urls[:5],
            "data": {"duplicates": dupes}
        }

class MetaDescriptionPresentCheck(BaseCheck):
    id = "meta_description_present"
    category = "onpage"
    title = "Meta Description Tag Existence"
    severity = "important"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        missing = [p for p in pages if not p.get("meta_description", "").strip()]
        if not missing:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "All crawled pages provide a meta description tag.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"missing_count": 0}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "fail",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"{len(missing)} page(s) lack a meta description; Google and AI agents must auto-generate arbitrary snippets.",
            "pages": [p.get("url") for p in missing],
            "data": {"missing_count": len(missing)}
        }

class MetaDescriptionLengthCheck(BaseCheck):
    id = "meta_description_length"
    category = "onpage"
    title = "Meta Description Length (70-160 chars)"
    severity = "nice"
    affects = ["google"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        invalid = []
        for p in pages:
            d = p.get("meta_description", "").strip()
            if d and (len(d) < audit_config.META_DESC_MIN_CHARS or len(d) > audit_config.META_DESC_MAX_CHARS):
                invalid.append((p.get("url"), len(d), d))
                
        if not invalid:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Meta descriptions fall within recommended length guidelines ({audit_config.META_DESC_MIN_CHARS}-{audit_config.META_DESC_MAX_CHARS} chars).",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"invalid_count": 0}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"{len(invalid)} page(s) have descriptions that are either too short or exceed 160 characters (risking truncation).",
            "pages": [item[0] for item in invalid[:5]],
            "data": {"invalid_descriptions": [{"url": i[0], "length": i[1]} for i in invalid[:5]]}
        }

class MetaDescriptionUniqueCheck(BaseCheck):
    id = "meta_description_unique"
    category = "onpage"
    title = "Unique Meta Descriptions Across Pages"
    severity = "important"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        dupes = site_facts.get("site", {}).get("duplicate_descriptions", {})
        if not dupes:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Every page features a customized, unique meta description.",
                "pages": [],
                "data": {"duplicate_count": 0}
            }
        affected_urls = []
        for urls in dupes.values():
            affected_urls.extend(urls)
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "fail",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"{len(dupes)} duplicate meta description(s) reused verbatim across multiple pages.",
            "pages": affected_urls[:5],
            "data": {"duplicates": dupes}
        }

class SingleH1Check(BaseCheck):
    id = "single_h1"
    category = "onpage"
    title = "Single <h1> Primary Heading per Page"
    severity = "important"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        invalid = [p for p in pages if len(p.get("h1", [])) != 1]
        
        if not invalid:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Each crawled page contains exactly one clear primary <h1> heading.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"invalid_count": 0}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"{len(invalid)} page(s) either lack an <h1> heading entirely or contain multiple competing <h1> tags.",
            "pages": [p.get("url") for p in invalid],
            "data": {"invalid_pages": [{"url": p.get("url"), "h1_count": len(p.get("h1", []))} for p in invalid]}
        }

class HeadingStructureCheck(BaseCheck):
    id = "heading_structure"
    category = "onpage"
    title = "Logical Heading Hierarchy (H1-H3)"
    severity = "nice"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        pages_without_subheadings = [p for p in pages if not p.get("h2", []) and not p.get("h3", [])]
        
        if len(pages_without_subheadings) <= len(pages) // 2:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Content is structured logically with subheadings (H2/H3) aiding AI entity parsing.",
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
            "evidence": f"{len(pages_without_subheadings)} page(s) lack secondary section subheadings (H2/H3), creating monolithic text blocks.",
            "pages": [p.get("url") for p in pages_without_subheadings[:5]],
            "data": {}
        }

class ImageAltCheck(BaseCheck):
    id = "image_alt"
    category = "onpage"
    title = "Image Accessibility & Descriptive Alt Text"
    severity = "important"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        total_images = sum(p.get("image_count", 0) for p in pages)
        total_missing = sum(p.get("missing_alt_count", 0) for p in pages)
        
        if total_images == 0:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "No image assets requiring alt text.",
                "pages": [],
                "data": {"total_images": 0, "missing_alt": 0}
            }
        
        missing_pages = [p for p in pages if p.get("missing_alt_count", 0) > 0]
        if total_missing == 0:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"All {total_images} images across crawled pages include descriptive alt attributes.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"total_images": total_images, "missing_alt": 0}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"{total_missing} out of {total_images} images lack descriptive alt text across {len(missing_pages)} page(s).",
            "pages": [p.get("url") for p in missing_pages[:5]],
            "data": {"total_images": total_images, "missing_alt": total_missing}
        }

class ThinContentCheck(BaseCheck):
    id = "thin_content"
    category = "onpage"
    title = "Content Depth & Word Count Threshold"
    severity = "important"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        thin_pages = [p for p in pages if p.get("word_count", 0) < audit_config.THIN_CONTENT_WORDS]
        
        if not thin_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"All crawled pages exceed the substantive content threshold (> {audit_config.THIN_CONTENT_WORDS} words).",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"thin_count": 0}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"{len(thin_pages)} page(s) have under {audit_config.THIN_CONTENT_WORDS} words of visible text, risking 'thin content' ranking penalties.",
            "pages": [p.get("url") for p in thin_pages],
            "data": {"thin_pages": [{"url": p.get("url"), "words": p.get("word_count")} for p in thin_pages]}
        }

class CanonicalOkCheck(BaseCheck):
    id = "canonical_ok"
    category = "onpage"
    title = "Canonical Link Tag Configuration"
    severity = "important"
    affects = ["google"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        missing_canonical = [p for p in pages if not p.get("canonical", "").strip()]
        
        if not missing_canonical:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "All scanned pages configure explicit <link rel='canonical'> tags.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"missing_count": 0}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"{len(missing_canonical)} page(s) lack a canonical link tag, leaving URL parameters vulnerable to duplicate content indexing.",
            "pages": [p.get("url") for p in missing_canonical],
            "data": {"missing_count": len(missing_canonical)}
        }

class NoindexFoundCheck(BaseCheck):
    id = "noindex_found"
    category = "onpage"
    title = "Search Indexing Status (No Accidental Noindex)"
    severity = "critical"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        noindexed = [p for p in pages if "noindex" in p.get("meta_robots", "")]
        
        if not noindexed:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "No accidental noindex meta tags found on public indexable pages.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"noindexed_count": 0}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "fail",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"CRITICAL: {len(noindexed)} page(s) contain a 'noindex' directive, instructing search engines to remove them from index.",
            "pages": [p.get("url") for p in noindexed],
            "data": {"noindexed_pages": [p.get("url") for p in noindexed]}
        }

class LangAttributeCheck(BaseCheck):
    id = "lang_attribute"
    category = "onpage"
    title = "HTML Language Declaration (<html lang='...'>)"
    severity = "nice"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        missing_lang = [p for p in pages if not p.get("lang", "").strip()]
        
        if not missing_lang:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"HTML lang tag configured consistently ({pages[0].get('lang')}) across pages.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"lang": pages[0].get("lang")}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"{len(missing_lang)} page(s) omit the <html lang='...'> attribute, hindering language-specific regional search targeting.",
            "pages": [p.get("url") for p in missing_lang],
            "data": {"missing_count": len(missing_lang)}
        }

class OpenGraphCheck(BaseCheck):
    id = "open_graph"
    category = "onpage"
    title = "Open Graph & Social Sharing Metadata"
    severity = "nice"
    affects = ["ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        missing_og = [p for p in pages if not p.get("og_tags", {}).get("og:title")]
        
        if not missing_og:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Open Graph social sharing metadata (og:title, og:description) present across pages.",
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
            "evidence": f"{len(missing_og)} page(s) lack complete Open Graph tags, resulting in poor link preview cards when cited by AI or shared on social.",
            "pages": [p.get("url") for p in missing_og[:5]],
            "data": {"missing_count": len(missing_og)}
        }
