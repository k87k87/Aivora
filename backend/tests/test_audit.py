import sys
import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

# Python standard test runner
from app.services.site_analyzer import is_disallowed_ip, validate_target_host
from app.services.audit.crawler import AuditCrawler
from app.services.audit.registry import ALL_CHECKS, run_all_checks, get_audit_metadata
from app.services.audit.scoring import calculate_audit_scores
from app.services.audit.jsonld_builder import build_deterministic_jsonld
from app.services.audit.gap_analysis import analyze_content_gaps
from app.services.audit.compare import compare_audits
from app.models import BusinessProfile, LocationProfile

def test_audit_ssrf_protection():
    """Verify SSRF protection rejects private, loopback, and cloud metadata IPs."""
    assert is_disallowed_ip("127.0.0.1") is True
    assert is_disallowed_ip("169.254.169.254") is True
    assert is_disallowed_ip("10.0.1.5") is True
    assert is_disallowed_ip("192.168.0.1") is True
    assert is_disallowed_ip("::1") is True
    # Public IPs allowed
    assert is_disallowed_ip("8.8.8.8") is False
    assert is_disallowed_ip("1.1.1.1") is False

def test_audit_registry_has_52_checks():
    """Verify all 52 audit checks are registered and distinct."""
    check_ids = [c.id for c in ALL_CHECKS]
    assert len(ALL_CHECKS) == 52, f"Expected 52 checks, found {len(ALL_CHECKS)}"
    assert len(check_ids) == len(set(check_ids)), "Check IDs must be strictly unique"

def test_audit_metadata_endpoint():
    """Verify metadata returns all required categories, severities, efforts, statuses, and stages."""
    meta = get_audit_metadata()
    assert "categories" in meta
    assert len(meta["categories"]) == 5
    assert "severities" in meta
    assert len(meta["severities"]) == 3
    assert "efforts" in meta
    assert "statuses" in meta
    assert "stages" in meta

def test_audit_scoring_weights_and_coverage():
    """Verify scoring logic calculates overall score, coverage, and category breakdowns."""
    sample_facts = {
        "domain": "example.com",
        "home_url": "https://example.com",
        "pages": {
            "https://example.com": {
                "status": 200,
                "title": "Example Business - Quality IT Services in Ahmedabad",
                "meta_description": "We provide premier web development, mobile apps, and cloud consulting services.",
                "h1": ["Example Business IT Services"],
                "word_count": 650,
                "jsonld": [{"@type": "LocalBusiness", "name": "Example Business"}],
                "viewport": True,
                "lang": "en",
                "images_total": 4,
                "images_missing_alt": 0,
                "phone_candidates": ["+91 98765 43210"],
                "email_candidates": ["info@example.com"],
                "links_internal": ["https://example.com/about", "https://example.com/contact"],
                "links_external": ["https://twitter.com/example"],
                "broken_internal": [],
                "broken_external": [],
                "open_graph": {"title": "Example Business"},
                "ai_crawler_status": {"GPTBot": "allowed", "ClaudeBot": "allowed"}
            }
        },
        "robots_txt_present": True,
        "robots_disallow": [],
        "sitemap_present": True,
        "sitemap_urls": ["https://example.com"],
        "www_consistency": True,
        "redirect_chains": [],
        "pagespeed": {"status": "not_configured"}
    }

    profile = BusinessProfile(
        business_name="Example Business",
        business_type="IT Services",
        offerings=["Web Development", "Mobile Apps"],
        location=LocationProfile(country="India", city="Ahmedabad", area="Prahladnagar", is_online_only=False)
    )

    findings = run_all_checks(sample_facts, profile)
    assert len(findings) == 52

    scores = calculate_audit_scores(findings)
    assert 0 <= scores["overall"] <= 100
    assert scores["total_checks"] == 52
    assert scores["applicable_checks"] > 0
    assert len(scores["categories"]) == 5

def test_online_only_business_marks_local_not_applicable():
    """Verify local checks are marked not_applicable for online-only businesses."""
    sample_facts = {
        "domain": "online-saas.com",
        "home_url": "https://online-saas.com",
        "pages": {
            "https://online-saas.com": {
                "status": 200,
                "title": "Cloud SaaS Platform Online",
                "meta_description": "Global SaaS platform for team collaboration and task management.",
                "h1": ["Global Cloud SaaS Platform"],
                "word_count": 800,
                "viewport": True,
                "lang": "en",
                "links_internal": [],
                "links_external": [],
                "broken_internal": [],
                "broken_external": [],
                "images_total": 2,
                "images_missing_alt": 0
            }
        },
        "robots_txt_present": True,
        "robots_disallow": [],
        "sitemap_present": True,
        "sitemap_urls": ["https://online-saas.com"],
        "www_consistency": True,
        "redirect_chains": [],
        "pagespeed": {"status": "not_configured"}
    }

    profile = BusinessProfile(
        business_name="Cloud SaaS",
        business_type="SaaS Platform",
        offerings=["Project Management"],
        location=LocationProfile(country="United States", is_online_only=True)
    )

    findings = run_all_checks(sample_facts, profile)
    local_findings = [f for f in findings if f["category"] == "local"]
    assert len(local_findings) == 10
    # Every local check should be marked not_applicable
    for f in local_findings:
        assert f["status"] == "not_applicable", f"Check {f['id']} should be not_applicable"

def test_jsonld_builder_generates_schema():
    """Verify deterministic Schema.org generator produces valid LocalBusiness JSON-LD."""
    profile = BusinessProfile(
        business_name="Qrious Tech",
        business_type="IT Services",
        offerings=["Web App Development", "AI Automation"],
        location=LocationProfile(country="India", city="Ahmedabad", area="Prahladnagar", is_online_only=False)
    )
    result = build_deterministic_jsonld(
        profile=profile,
        website_url="https://qrioustech.com",
        crawled_pages=[{
            "phones_found": ["+91 99999 88888"],
            "emails_found": ["contact@qrioustech.com"]
        }]
    )
    schema = result["schema_dict"]
    assert schema["@context"] == "https://schema.org"
    assert schema["@type"] in ("ProfessionalService", "LocalBusiness")
    assert schema["name"] == "Qrious Tech"
    assert schema["url"] == "https://qrioustech.com"
    assert schema["telephone"] == "+91 99999 88888"
    assert "Ahmedabad" in schema["address"]["addressLocality"]
    assert "missing_fields" in result

def test_compare_audits_computes_deltas():
    """Verify comparison logic properly identifies fixed issues, new issues, and score deltas."""
    current = {
        "scores": {
            "overall": 85,
            "categories": [{"category": "technical", "score": 90}]
        },
        "findings": [
            {"id": "https_enforced", "status": "pass", "title": "HTTPS Enforced", "evidence": "OK"},
            {"id": "sitemap_present", "status": "fail", "title": "Sitemap Missing", "evidence": "404"}
        ]
    }
    previous = {
        "scores": {
            "overall": 70,
            "categories": [{"category": "technical", "score": 75}]
        },
        "findings": [
            {"id": "https_enforced", "status": "fail", "title": "HTTPS Enforced", "evidence": "HTTP used"},
            {"id": "sitemap_present", "status": "pass", "title": "Sitemap Missing", "evidence": "Present"}
        ]
    }

    comp = compare_audits(current, previous)
    assert comp["overall_delta"] == 15
    assert comp["current_overall_score"] == 85
    assert comp["previous_overall_score"] == 70
    assert len(comp["fixed_findings"]) == 1
    assert comp["fixed_findings"][0]["id"] == "https_enforced"
    assert len(comp["new_findings"]) == 1
    assert comp["new_findings"][0]["id"] == "sitemap_present"

if __name__ == "__main__":
    test_audit_ssrf_protection()
    test_audit_registry_has_52_checks()
    test_audit_metadata_endpoint()
    test_audit_scoring_weights_and_coverage()
    test_online_only_business_marks_local_not_applicable()
    test_jsonld_builder_generates_schema()
    test_compare_audits_computes_deltas()
    print("ALL 7 AUDIT UNIT & INTEGRATION TESTS PASSED SUCCESSFULLY!")
