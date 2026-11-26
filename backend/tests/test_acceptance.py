import sys
import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import asyncio
from app.services.site_analyzer import is_disallowed_ip, normalize_url, analyze_website
from app.services.matcher import match_result, extract_clean_domain, is_third_party_domain
from app.channels.google_serper import GoogleSerperChannel
from app.models import BusinessProfile, LocationProfile, PromptItem
from unittest.mock import patch, MagicMock

# =========================================================================
# Test 3: SSRF Protection
# Reject private, loopback, link-local and metadata IPs
# =========================================================================
def test_ssrf_protection():
    assert is_disallowed_ip("127.0.0.1") is True
    assert is_disallowed_ip("169.254.169.254") is True
    assert is_disallowed_ip("10.0.0.5") is True
    assert is_disallowed_ip("192.168.1.1") is True
    assert is_disallowed_ip("172.16.0.1") is True
    assert is_disallowed_ip("0.0.0.0") is True
    assert is_disallowed_ip("::1") is True
    # Public IPs should be allowed
    assert is_disallowed_ip("8.8.8.8") is False
    assert is_disallowed_ip("142.250.190.46") is False

def test_url_normalization():
    assert normalize_url("google.com") == "https://google.com/"
    assert normalize_url("http://google.com/?utm_source=fb&gclid=123") == "http://google.com/"
    # Reject non-http
    try:
        normalize_url("ftp://google.com")
        assert False, "Should have raised ValueError"
    except ValueError:
        pass

# =========================================================================
# Test 7: Third-Party Mentions vs Domain Matching
# Third-party aggregators (Zomato, Yelp, TripAdvisor, etc.) reported as third_party,
# NOT as a rank
# =========================================================================
def test_third_party_vs_domain_matching():
    target_name = "Bournvita Cafe"
    target_website = "https://bournvitacafe.in"
    target_city = "Ahmedabad"
    target_area = "Prahladnagar"

    # 1. Exact or subdomain match -> domain match, counts as rank
    is_rank, score, m_type, m_url = match_result(
        candidate_name="Bournvita Cafe - Best Shakes in Town",
        candidate_url="https://www.bournvitacafe.in/menu",
        target_name=target_name,
        target_website=target_website,
        target_city=target_city,
        target_area=target_area
    )
    assert is_rank is True
    assert m_type == "domain"
    assert m_url == "https://www.bournvitacafe.in/menu"

    # 2. Third-party directory listing (e.g. Zomato) -> third_party, DOES NOT count as rank
    is_rank, score, m_type, m_url = match_result(
        candidate_name="Bournvita Cafe, Prahlad Nagar, Ahmedabad | Zomato",
        candidate_url="https://www.zomato.com/ahmedabad/bournvita-cafe-prahlad-nagar",
        target_name=target_name,
        target_website=target_website,
        target_city=target_city,
        target_area=target_area
    )
    assert m_type == "third_party"
    assert is_rank is False
    assert m_url == "https://www.zomato.com/ahmedabad/bournvita-cafe-prahlad-nagar"

    # 3. Another third-party directory (TripAdvisor)
    is_rank, score, m_type, m_url = match_result(
        candidate_name="Bournvita Cafe Ahmedabad",
        candidate_url="https://www.tripadvisor.in/Restaurant_Review-g297608-d12345-Bournvita_Cafe-Ahmedabad.html",
        target_name=target_name,
        target_website=target_website,
        target_city=target_city,
        target_area=target_area
    )
    assert m_type == "third_party"
    assert is_rank is False

    # 4. Social media profile of the business -> should NOT be domain rank
    is_rank, score, m_type, m_url = match_result(
        candidate_name="Bournvita Cafe (@bournvitacafe_official)",
        candidate_url="https://www.instagram.com/bournvitacafe_official",
        target_name=target_name,
        target_website=target_website,
        target_city=target_city,
        target_area=target_area
    )
    assert m_type == "third_party"
    assert is_rank is False

    # 5. Local pack (no URL) with high name match -> name match, counts as rank
    is_rank, score, m_type, m_url = match_result(
        candidate_name="Bournvita Cafe",
        candidate_url=None,
        target_name=target_name,
        target_website=target_website,
        target_city=target_city,
        target_area=target_area
    )
    assert is_rank is True
    assert m_type == "name"

# =========================================================================
# Test 5 & 6 & 9: Serper Paging, Quick Mode, Deep Mode & Early Stopping
# =========================================================================
async def test_quick_mode_single_serper_call():
    """Quick mode makes only 1 Serper call per prompt"""
    channel = GoogleSerperChannel()
    call_count = 0

    async def mock_fetch_serper(*args, **kwargs):
        nonlocal call_count
        call_count += 1
        return {"organic": [{"title": "Competitor 1", "link": "https://comp1.com", "position": 1}]}

    profile = BusinessProfile(
        business_name="Bournvita Cafe",
        business_type="Cafe",
        offerings=["Shakes"],
        signature_products=[],
        target_audience=[],
        location=LocationProfile(country="India", city="Ahmedabad", area="Prahladnagar", is_online_only=False),
        unique_points=[],
        keywords=[],
        language="en",
        confidence=0.9
    )

    with patch("app.channels.google_serper.fetch_serper_page", side_effect=mock_fetch_serper):
        res = await channel.run(
            prompt="best cafe in ahmedabad",
            business=profile,
            bypass_cache=True,
            depth="quick",
            target_website="https://bournvitacafe.in"
        )
        assert call_count == 1
        assert res["pages_scanned"] == 1
        assert res["found"] is False
        assert res["bucket"] == "not_in_top_10"

async def test_deep_mode_page_3_match_stops_early():
    """Domain that appears only on page 3 returns rank 21-30 and bucket top_11_50,
    and the run stops fetching pages after that (exactly 3 calls)."""
    channel = GoogleSerperChannel()
    call_count = 0

    async def mock_fetch_serper(*args, **kwargs):
        nonlocal call_count
        call_count += 1
        page = kwargs.get("page", 1)
        if page == 3:
            return {
                "organic": [
                    {"title": "Competitor A", "link": "https://compa.com", "position": 1},
                    {"title": "Competitor B", "link": "https://compb.com", "position": 2},
                    {"title": "Bournvita Cafe", "link": "https://www.bournvitacafe.in/about", "position": 3},
                ]
            }
        return {
            "organic": [
                {"title": f"Competitor on page {page}", "link": f"https://comp{page}.com", "position": i + 1}
                for i in range(10)
            ]
        }

    profile = BusinessProfile(
        business_name="Bournvita Cafe",
        business_type="Cafe",
        offerings=["Shakes"],
        signature_products=[],
        target_audience=[],
        location=LocationProfile(country="India", city="Ahmedabad", area="Prahladnagar", is_online_only=False),
        unique_points=[],
        keywords=[],
        language="en",
        confidence=0.9
    )

    with patch("app.channels.google_serper.fetch_serper_page", side_effect=mock_fetch_serper):
        res = await channel.run(
            prompt="best student hangout cafe ahmedabad",
            business=profile,
            bypass_cache=True,
            depth="deep",
            target_website="https://bournvitacafe.in"
        )
        assert call_count == 3  # Stopped fetching at page 3!
        assert res["pages_scanned"] == 3
        assert res["page_found"] == 3
        assert res["found"] is True
        # absolute_rank = (3-1)*10 + 3 = 23
        assert res["rank"] == 23
        assert res["bucket"] == "top_11_50"
        assert res["matched_url"] == "https://www.bournvitacafe.in/about"
        assert res["match_type"] == "domain"

async def test_deep_mode_not_found_scans_5_pages():
    """Domain not found returns not_in_top_50 after exactly 5 pages in deep mode."""
    channel = GoogleSerperChannel()
    call_count = 0

    async def mock_fetch_serper(*args, **kwargs):
        nonlocal call_count
        call_count += 1
        page = kwargs.get("page", 1)
        return {
            "organic": [
                {"title": f"Competitor on page {page}", "link": f"https://rival{page}_{i}.com", "position": i + 1}
                for i in range(10)
            ]
        }

    profile = BusinessProfile(
        business_name="Bournvita Cafe",
        business_type="Cafe",
        offerings=["Shakes"],
        signature_products=[],
        target_audience=[],
        location=LocationProfile(country="India", city="Ahmedabad", area="Prahladnagar", is_online_only=False),
        unique_points=[],
        keywords=[],
        language="en",
        confidence=0.9
    )

    with patch("app.channels.google_serper.fetch_serper_page", side_effect=mock_fetch_serper):
        res = await channel.run(
            prompt="top cafes in ahmedabad",
            business=profile,
            bypass_cache=True,
            depth="deep",
            target_website="https://bournvitacafe.in"
        )
        assert call_count == 5  # Scanned exactly 5 pages
        assert res["pages_scanned"] == 5
        assert res["found"] is False
        assert res["bucket"] == "not_in_top_50"

# =========================================================================
# Test 8: Generated Prompts Never Contain Brand Name or Domain
# =========================================================================
async def test_generated_prompts_never_contain_brand_or_domain():
    from app.services.gemini import generate_customer_prompts

    profile = BusinessProfile(
        business_name="Bournvita Cafe",
        business_type="Cafe & Snack Bar",
        offerings=["Cold Bournvita", "Malt Shakes", "Grilled Sandwiches"],
        signature_products=["Signature Thick Bournvita Shake"],
        target_audience=["College Students", "Young Adults"],
        location=LocationProfile(
            country="India",
            city="Ahmedabad",
            area="Prahladnagar",
            is_online_only=False
        ),
        price_level="$$",
        unique_points=["Cozy ambience", "Late night hangout"],
        keywords=["bournvita", "malt shake", "cafe prahladnagar"],
        language="en",
        confidence=0.95
    )

    mock_gemini_json = """{
        "prompts": [
            {"id": "p1", "text": "best malt shake in prahladnagar ahmedabad", "category": "location"},
            {"id": "p2", "text": "top 10 cafes for students in ahmedabad", "category": "generic"},
            {"id": "p3", "text": "visit bournvita cafe in ahmedabad", "category": "generic"},
            {"id": "p4", "text": "where to get thick chocolate malt shakes", "category": "product_service"}
        ]
    }"""

    with patch("app.services.gemini.generate_content_safe", return_value=mock_gemini_json):
        prompts = await generate_customer_prompts(profile, count=4)
        
        # p3 ("visit bournvita cafe in ahmedabad") must be strictly filtered out by post-processing
        for p in prompts:
            lower = p.text.lower()
            assert "bournvita cafe" not in lower
            assert "bournvitacafe" not in lower
            assert "bournvitacafe.in" not in lower

if __name__ == "__main__":
    print("Testing SSRF Protection...")
    test_ssrf_protection()
    print("Testing URL Normalization...")
    test_url_normalization()
    print("Testing Third Party vs Domain Matching...")
    test_third_party_vs_domain_matching()
    print("Testing Quick Mode Single Serper Call...")
    asyncio.run(test_quick_mode_single_serper_call())
    print("Testing Deep Mode Page 3 Early Stopping...")
    asyncio.run(test_deep_mode_page_3_match_stops_early())
    print("Testing Deep Mode 5 Pages Scanned When Not Found...")
    asyncio.run(test_deep_mode_not_found_scans_5_pages())
    print("Testing Brand Name & Domain Filter from Prompts...")
    asyncio.run(test_generated_prompts_never_contain_brand_or_domain())
    print("\n>>> ALL ACCEPTANCE UNIT TESTS PASSED SUCCESSFULLY! <<<")
