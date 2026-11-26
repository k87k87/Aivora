from typing import Dict, Any, List
from app.services.audit.checks.technical import BaseCheck

SCHEMA_TYPES_COMMON = [
    "localbusiness", "restaurant", "cafeorcoffeeshop", "organization", "corporation",
    "professionalservice", "store", "lodgingbusiness", "hotel", "dentist", "physician",
    "medicalbusiness", "educationalorganization", "financialservice", "bakery", "barorpub"
]

class JsonLdPresentCheck(BaseCheck):
    id = "jsonld_present"
    category = "structured"
    title = "Schema.org JSON-LD Structured Data Presence"
    severity = "critical"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        pages_with_schema = [p for p in pages if len(p.get("jsonld_blocks", [])) > 0]
        
        if pages_with_schema:
            types_found = []
            for p in pages_with_schema:
                for b in p.get("jsonld_blocks", []):
                    t = b.get("@type")
                    if t and t not in types_found:
                        types_found.append(t if isinstance(t, str) else str(t))
                        
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Structured JSON-LD markup found across {len(pages_with_schema)} page(s) (Types: {', '.join(types_found[:4])}).",
                "pages": [p.get("url") for p in pages_with_schema[:3]],
                "data": {"types_found": types_found}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "fail",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "No Schema.org JSON-LD structured data detected. AI engines and Google Search cannot disambiguate your entity attributes deterministically.",
            "pages": [p.get("url") for p in pages[:3]],
            "data": {"pages_with_schema": 0}
        }

class JsonLdValidCheck(BaseCheck):
    id = "jsonld_valid"
    category = "structured"
    title = "JSON-LD Syntax & Formatting Validity"
    severity = "critical"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        malformed_pages = []
        has_any_schema = False
        
        for p in pages:
            for b in p.get("jsonld_blocks", []):
                has_any_schema = True
                if b.get("@error") == "malformed_json_ld":
                    malformed_pages.append(p.get("url"))
                    
        if not has_any_schema:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "No JSON-LD blocks present on the site to validate.",
                "pages": [],
                "data": {}
            }
            
        if not malformed_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "All parsed JSON-LD structured data blocks feature valid JSON syntax.",
                "pages": [p.get("url") for p in pages if p.get("jsonld_blocks")][:3],
                "data": {"valid": True}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "fail",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"{len(malformed_pages)} page(s) contain malformed JSON-LD syntax (parser error).",
            "pages": malformed_pages,
            "data": {"malformed_pages": malformed_pages}
        }

class JsonLdTypeFitsBusinessCheck(BaseCheck):
    id = "jsonld_type_fits_business"
    category = "structured"
    title = "Schema @type Semantic Fit with Business Category"
    severity = "important"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        types_found = []
        for p in pages:
            for b in p.get("jsonld_blocks", []):
                t = b.get("@type")
                if t:
                    if isinstance(t, str):
                        types_found.append(t.lower())
                    elif isinstance(t, list):
                        types_found.extend([str(item).lower() for item in t])
                        
        if not types_found:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "No Schema.org @type detected on crawled pages.",
                "pages": [],
                "data": {}
            }
            
        has_business_type = any(
            any(comm in t for comm in SCHEMA_TYPES_COMMON) for t in types_found
        )
        
        if has_business_type:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Declared schema type ({', '.join(types_found[:3])}) represents a relevant business entity.",
                "pages": [p.get("url") for p in pages if p.get("jsonld_blocks")][:3],
                "data": {"types": types_found}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"Found schema types ({', '.join(types_found[:3])}) but missing a specific LocalBusiness or Organization sub-type for your industry.",
            "pages": [p.get("url") for p in pages if p.get("jsonld_blocks")][:3],
            "data": {"types": types_found}
        }

class RequiredFieldsCompleteCheck(BaseCheck):
    id = "required_fields_complete"
    category = "structured"
    title = "Complete Entity Attributes (Name, Address, Phone, Geo)"
    severity = "important"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        all_blocks = []
        for p in pages:
            all_blocks.extend(p.get("jsonld_blocks", []))
            
        if not all_blocks:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "No structured data blocks found to evaluate field completeness.",
                "pages": [],
                "data": {}
            }
            
        # Check standard core properties
        keys_present = set()
        for b in all_blocks:
            keys_present.update(k.lower() for k in b.keys())
            
        expected = ["name", "url", "address", "telephone", "image"]
        missing_keys = [k for k in expected if k not in keys_present]
        
        if not missing_keys:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Core entity fields (name, url, address, telephone, image) are present in structured data.",
                "pages": [p.get("url") for p in pages if p.get("jsonld_blocks")][:3],
                "data": {"present_keys": list(keys_present)}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"Structured markup is missing recommended entity fields: {', '.join(missing_keys)}.",
            "pages": [p.get("url") for p in pages if p.get("jsonld_blocks")][:3],
            "data": {"missing_keys": missing_keys}
        }

class FaqSchemaWhenFaqContentExistsCheck(BaseCheck):
    id = "faq_schema_when_faq_content_exists"
    category = "structured"
    title = "FAQPage Schema When FAQ Content Exists"
    severity = "nice"
    affects = ["google", "ai"]
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        pages = site_facts.get("pages", [])
        faq_pages = [p for p in pages if p.get("faq_present", False)]
        
        if not faq_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "not_applicable",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "No FAQ section detected in page copy; FAQPage schema not required.",
                "pages": [],
                "data": {}
            }
            
        has_faq_schema = False
        for p in faq_pages:
            for b in p.get("jsonld_blocks", []):
                t = str(b.get("@type", "")).lower()
                if "faqpage" in t:
                    has_faq_schema = True
                    break
                    
        if has_faq_schema:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "FAQPage structured data markup is implemented for your FAQ content.",
                "pages": [p.get("url") for p in faq_pages],
                "data": {"has_faq_schema": True}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"Page content features FAQs on {len(faq_pages)} page(s), but lacks FAQPage schema.org structured markup for rich SERP snippets.",
            "pages": [p.get("url") for p in faq_pages],
            "data": {"has_faq_schema": False}
        }
