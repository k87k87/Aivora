from typing import List, Dict, Any
from app.services.audit.checks.technical import (
    HttpsEnforcedCheck,
    HttpToHttpsRedirectCheck,
    WwwConsistencyCheck,
    PagesReturnOkCheck,
    BrokenInternalLinksCheck,
    BrokenExternalLinksCheck,
    RedirectChainsCheck,
    RobotsTxtPresentCheck,
    RobotsBlocksGooglebotCheck,
    SitemapPresentCheck,
    SitemapUrlsValidCheck,
    MobileViewportCheck,
    JsDependentContentCheck,
    MixedContentCheck,
    Custom404Check
)
from app.services.audit.checks.onpage import (
    TitlePresentCheck,
    TitleLengthCheck,
    TitleUniqueCheck,
    MetaDescriptionPresentCheck,
    MetaDescriptionLengthCheck,
    MetaDescriptionUniqueCheck,
    SingleH1Check,
    HeadingStructureCheck,
    ImageAltCheck,
    ThinContentCheck,
    CanonicalOkCheck,
    NoindexFoundCheck,
    LangAttributeCheck,
    OpenGraphCheck
)
from app.services.audit.checks.local import (
    NameAddressPhoneVisibleCheck,
    NapConsistentAcrossPagesCheck,
    CityOrAreaInTitleOrH1Check,
    CityOrAreaInBodyCheck,
    PhoneClickableCheck,
    MapPresentCheck,
    OpeningHoursPresentCheck,
    GbpLinkPresentCheck,
    ReviewsOrTestimonialsCheck,
    ContactPageExistsCheck
)
from app.services.audit.checks.structured import (
    JsonLdPresentCheck,
    JsonLdValidCheck,
    JsonLdTypeFitsBusinessCheck,
    RequiredFieldsCompleteCheck,
    FaqSchemaWhenFaqContentExistsCheck
)
from app.services.audit.checks.ai_readiness import (
    AiCrawlersAllowedCheck,
    KeyInfoInTextNotImagesOrPdfCheck,
    OfferingsStatedClearlyCheck,
    AboutContentPresentCheck,
    FaqContentPresentCheck,
    FreshnessSignalsCheck,
    EntityClearOnHomepageCheck,
    LlmsTxtPresentCheck
)

ALL_CHECKS = [
    # Technical
    HttpsEnforcedCheck(),
    HttpToHttpsRedirectCheck(),
    WwwConsistencyCheck(),
    PagesReturnOkCheck(),
    BrokenInternalLinksCheck(),
    BrokenExternalLinksCheck(),
    RedirectChainsCheck(),
    RobotsTxtPresentCheck(),
    RobotsBlocksGooglebotCheck(),
    SitemapPresentCheck(),
    SitemapUrlsValidCheck(),
    MobileViewportCheck(),
    JsDependentContentCheck(),
    MixedContentCheck(),
    Custom404Check(),

    # On-Page
    TitlePresentCheck(),
    TitleLengthCheck(),
    TitleUniqueCheck(),
    MetaDescriptionPresentCheck(),
    MetaDescriptionLengthCheck(),
    MetaDescriptionUniqueCheck(),
    SingleH1Check(),
    HeadingStructureCheck(),
    ImageAltCheck(),
    ThinContentCheck(),
    CanonicalOkCheck(),
    NoindexFoundCheck(),
    LangAttributeCheck(),
    OpenGraphCheck(),

    # Local
    NameAddressPhoneVisibleCheck(),
    NapConsistentAcrossPagesCheck(),
    CityOrAreaInTitleOrH1Check(),
    CityOrAreaInBodyCheck(),
    PhoneClickableCheck(),
    MapPresentCheck(),
    OpeningHoursPresentCheck(),
    GbpLinkPresentCheck(),
    ReviewsOrTestimonialsCheck(),
    ContactPageExistsCheck(),

    # Structured Data
    JsonLdPresentCheck(),
    JsonLdValidCheck(),
    JsonLdTypeFitsBusinessCheck(),
    RequiredFieldsCompleteCheck(),
    FaqSchemaWhenFaqContentExistsCheck(),

    # AI Readiness
    AiCrawlersAllowedCheck(),
    KeyInfoInTextNotImagesOrPdfCheck(),
    OfferingsStatedClearlyCheck(),
    AboutContentPresentCheck(),
    FaqContentPresentCheck(),
    FreshnessSignalsCheck(),
    EntityClearOnHomepageCheck(),
    LlmsTxtPresentCheck()
]

def run_all_checks(site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> List[Dict[str, Any]]:
    findings = []
    for check in ALL_CHECKS:
        try:
            res = check.evaluate(site_facts, profile, run_summary)
            findings.append(res)
        except Exception as e:
            findings.append({
                "id": check.id,
                "category": check.category,
                "title": check.title,
                "status": "unknown",
                "severity": check.severity,
                "affects": check.affects,
                "effort": check.effort,
                "evidence": f"Evaluation error during check: {e}",
                "pages": [],
                "data": {},
                "priority_score": 0.0
            })
    return findings

def get_audit_metadata() -> Dict[str, Any]:
    return {
        "categories": [
            {"id": "technical", "label": "Technical Foundation", "description": "Crawlability, HTTPS, redirects, sitemaps, and server health"},
            {"id": "onpage", "label": "On-Page Content & SEO", "description": "Headings, title tags, descriptions, content depth, and image alt text"},
            {"id": "local", "label": "Local Visibility & Signals", "description": "NAP visibility, regional keyword presence, maps, and Google Business Profile links"},
            {"id": "structured", "label": "Structured Schema Data", "description": "Schema.org JSON-LD definitions for entity and rich snippet disambiguation"},
            {"id": "ai_readiness", "label": "AI Search Readiness", "description": "AI crawler accessibility (GPTBot, Claude), content structure, and Q&A clarity"}
        ],
        "severities": [
            {"id": "critical", "label": "Critical Issue", "color": "rose"},
            {"id": "important", "label": "Important Recommendation", "color": "amber"},
            {"id": "nice", "label": "Good Practice", "color": "blue"}
        ],
        "efforts": [
            {"id": "minutes", "label": "Quick Fix (Minutes)"},
            {"id": "hour", "label": "Moderate (1-2 Hours)"},
            {"id": "developer", "label": "Developer Required"}
        ],
        "statuses": [
            {"id": "pass", "label": "Passed"},
            {"id": "fail", "label": "Failed"},
            {"id": "warn", "label": "Needs Improvement"},
            {"id": "unknown", "label": "Unknown / Unavailable"},
            {"id": "not_applicable", "label": "Not Applicable"}
        ],
        "stages": [
            {"id": "discovering_pages", "label": "Discovering Pages & Sitemap"},
            {"id": "reading_pages", "label": "Auditing Content & Structure"},
            {"id": "checking_links", "label": "Checking Links & Directive Files"},
            {"id": "analysing_gaps", "label": "Analyzing Search Query Gaps"},
            {"id": "writing_plan", "label": "Generating Improvement Plan"}
        ]
    }
