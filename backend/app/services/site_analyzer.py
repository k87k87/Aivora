import re
import json
import socket
import logging
import ipaddress
from urllib.parse import urlparse, urljoin, parse_qsl, urlencode, urlunparse
from typing import List, Dict, Any, Tuple, Optional, Set
import httpx
from bs4 import BeautifulSoup

from app.config import settings
from app.models import BusinessProfile, LocationProfile
from app.services.gemini import generate_content_safe, clean_json_payload

logger = logging.getLogger(__name__)

USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Aivora/1.0"
INTERNAL_KEYWORDS = ("about", "menu", "services", "products", "shop", "pricing", "contact", "location")
MAX_PAGE_BYTES = 3 * 1024 * 1024  # 3 MB
TIMEOUT_SECONDS = 10.0
MAX_REDIRECTS = 3

def is_disallowed_ip(ip_str: str) -> bool:
    """Check if an IP is private, loopback, link-local, multicast, reserved, or metadata."""
    try:
        ip = ipaddress.ip_address(ip_str)
        if (
            ip.is_private or
            ip.is_loopback or
            ip.is_link_local or
            ip.is_multicast or
            ip.is_reserved or
            ip.is_unspecified or
            str(ip).startswith("169.254.")
        ):
            return True
        return False
    except Exception:
        return True

def validate_target_host(hostname: str):
    """Resolve host and reject private, loopback, link-local, or cloud metadata IPs."""
    host = hostname.split(":")[0].strip("[]")
    if not host:
        raise ValueError("Invalid target host.")
    
    # Quick check for raw IPs
    try:
        if is_disallowed_ip(host):
            raise ValueError(f"Access to restricted or private IP address '{host}' is blocked.")
    except ValueError:
        pass  # It's a hostname, resolve via DNS

    try:
        addr_info = socket.getaddrinfo(host, None)
        if not addr_info:
            raise ValueError(f"Could not resolve host '{host}'.")
        for item in addr_info:
            sockaddr = item[4]
            ip_str = sockaddr[0]
            if is_disallowed_ip(ip_str):
                raise ValueError(f"Access to private/internal network address ({ip_str}) is prohibited.")
    except socket.gaierror as e:
        raise ValueError(f"Could not resolve host '{host}': {e}")

def normalize_url(raw_url: str) -> str:
    """Validate and normalize URL: add https:// if missing, clean query tracking params."""
    if not raw_url or not raw_url.strip():
        raise ValueError("Website URL is required.")
    
    u = raw_url.strip()
    if not re.match(r"^https?://", u, re.IGNORECASE):
        u = "https://" + u
        
    parsed = urlparse(u)
    if parsed.scheme.lower() not in ("http", "https"):
        raise ValueError("Only http:// and https:// URLs are allowed.")
    
    if not parsed.netloc:
        raise ValueError("Invalid website address format.")
        
    validate_target_host(parsed.netloc)
    
    # Strip tracking parameters (utm_*, fbclid, gclid, etc.)
    query_pairs = parse_qsl(parsed.query)
    clean_pairs = [
        (k, v) for k, v in query_pairs 
        if not any(k.lower().startswith(p) for p in ("utm_", "fbclid", "gclid", "ref", "source", "mc_", "_ga"))
    ]
    clean_query = urlencode(clean_pairs)
    clean_path = parsed.path or "/"
    
    return urlunparse((parsed.scheme.lower(), parsed.netloc.lower(), clean_path, "", clean_query, ""))

def extract_registered_domain(url_or_host: str) -> str:
    """Normalize hostname and return base domain (e.g. https://www.example.co.uk -> example.co.uk)."""
    if "://" in url_or_host:
        host = urlparse(url_or_host).netloc.lower()
    else:
        host = url_or_host.lower().strip()
    host = host.split(":")[0]
    if host.startswith("www."):
        host = host[4:]
    return host

async def fetch_page_content(client: httpx.AsyncClient, url: str) -> Tuple[Optional[str], Optional[str], Optional[str]]:
    """
    Fetch a page with SSRF protection, max 3 redirects, 10s timeout, and 3MB size limit.
    Returns (html_content, final_url, error_message).
    """
    current_url = url
    redirects_followed = 0

    while redirects_followed <= MAX_REDIRECTS:
        parsed = urlparse(current_url)
        validate_target_host(parsed.netloc)
        
        try:
            # Polite headers without sending any internal authorization or API keys
            headers = {
                "User-Agent": USER_AGENT,
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9",
            }
            resp = await client.get(current_url, headers=headers, follow_redirects=False, timeout=TIMEOUT_SECONDS)
            
            # Check redirect
            if resp.status_code in (301, 302, 303, 307, 308):
                location = resp.headers.get("location")
                if not location:
                    return None, current_url, "Redirect without location header."
                current_url = urljoin(current_url, location)
                redirects_followed += 1
                if redirects_followed > MAX_REDIRECTS:
                    return None, current_url, "Exceeded maximum allowed redirects (3)."
                continue

            if resp.status_code >= 400:
                return None, current_url, f"HTTP error {resp.status_code}"

            content_type = resp.headers.get("content-type", "").lower()
            if "text/html" not in content_type and "application/xhtml" not in content_type:
                # Still try to parse if body has html
                if not resp.text.strip().startswith("<"):
                    return None, current_url, f"Non-HTML content type: {content_type}"

            # Check size limit
            content = resp.text
            if len(content.encode("utf-8")) > MAX_PAGE_BYTES:
                content = content[:MAX_PAGE_BYTES]

            return content, str(resp.url), None

        except Exception as e:
            logger.warning(f"Error fetching {current_url}: {e}")
            return None, current_url, str(e)

    return None, current_url, "Too many redirects"

def parse_html_features(html: str, base_url: str) -> Dict[str, Any]:
    """Parse title, meta description, headings, nav links, visible text, and JSON-LD schema."""
    soup = BeautifulSoup(html, "html.parser")

    # Title & Meta Description
    title = soup.title.string.strip() if (soup.title and soup.title.string) else ""
    meta_desc = ""
    desc_tag = soup.find("meta", attrs={"name": re.compile(r"^description$", re.I)}) or \
               soup.find("meta", attrs={"property": re.compile(r"^og:description$", re.I)})
    if desc_tag and desc_tag.get("content"):
        meta_desc = str(desc_tag["content"]).strip()

    # Headings
    headings = []
    for h in soup.find_all(["h1", "h2", "h3"]):
        t = h.get_text(strip=True)
        if t and len(t) > 3 and t not in headings:
            headings.append(t)

    # Nav links
    nav_labels = []
    internal_links: List[str] = []
    base_domain = extract_registered_domain(base_url)

    for a in soup.find_all("a", href=True):
        text = a.get_text(strip=True)
        href = a["href"].strip()
        full_url = urljoin(base_url, href)
        parsed_link = urlparse(full_url)
        link_domain = extract_registered_domain(parsed_link.netloc)

        if text and len(text) > 2 and text not in nav_labels:
            nav_labels.append(text)

        # Check for relevant internal pages
        if link_domain == base_domain and parsed_link.scheme in ("http", "https"):
            lower_target = (parsed_link.path + " " + text).lower()
            if any(k in lower_target for k in INTERNAL_KEYWORDS):
                clean_target = urlunparse((parsed_link.scheme, parsed_link.netloc, parsed_link.path, "", "", ""))
                if clean_target not in internal_links and clean_target != base_url:
                    internal_links.append(clean_target)

    # JSON-LD Schema.org Data
    json_ld_data: List[Dict[str, Any]] = []
    for script in soup.find_all("script", attrs={"type": re.compile(r"application/ld\+json", re.I)}):
        try:
            raw_text = script.string
            if raw_text:
                parsed_json = json.loads(raw_text)
                if isinstance(parsed_json, dict):
                    json_ld_data.append(parsed_json)
                elif isinstance(parsed_json, list):
                    json_ld_data.extend([x for x in parsed_json if isinstance(x, dict)])
        except Exception:
            continue

    # Clean visible text
    for tag in soup(["script", "style", "noscript", "svg", "header", "footer"]):
        tag.decompose()
    visible_text = soup.get_text(separator=" ", strip=True)
    visible_text = re.sub(r"\s+", " ", visible_text).strip()

    return {
        "title": title,
        "meta_description": meta_desc,
        "headings": headings[:15],
        "nav_labels": nav_labels[:20],
        "visible_text": visible_text,
        "json_ld": json_ld_data,
        "internal_links": internal_links
    }

async def tavily_extract_fallback(url: str) -> Optional[str]:
    """Fallback for JavaScript-heavy single-page applications using Tavily Extract."""
    if not settings.has_tavily():
        return None
    try:
        endpoint = "https://api.tavily.com/extract"
        headers = {
            "Authorization": f"Bearer {settings.TAVILY_API_KEY}",
            "Content-Type": "application/json"
        }
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(endpoint, headers=headers, json={"urls": [url]})
            if resp.status_code == 200:
                data = resp.json()
                results = data.get("results", [])
                if results and "raw_content" in results[0]:
                    return results[0]["raw_content"]
    except Exception as e:
        logger.warning(f"Tavily Extract fallback failed for {url}: {e}")
    return None

async def analyze_website(target_url: str) -> Tuple[BusinessProfile, List[str], List[str]]:
    """
    Crawls target homepage plus up to 4 relevant internal pages, extracts structured text & schema,
    and prompts Gemini to return a validated BusinessProfile.
    """
    warnings: List[str] = []
    clean_url = normalize_url(target_url)
    pages_scanned: List[str] = [clean_url]
    collected_texts: List[str] = []
    schema_entities: List[Dict[str, Any]] = []

    async with httpx.AsyncClient() as client:
        # Fetch homepage
        html, final_url, err = await fetch_page_content(client, clean_url)
        if err or not html:
            warnings.append(f"Failed to fetch homepage: {err or 'Empty response'}")
            # Try Tavily fallback
            tavily_text = await tavily_extract_fallback(clean_url)
            if tavily_text and len(tavily_text) >= 100:
                collected_texts.append(f"PAGE: {clean_url}\n{tavily_text[:5000]}")
            else:
                return _build_fallback_profile(clean_url, warnings)
        else:
            features = parse_html_features(html, clean_url)
            schema_entities.extend(features["json_ld"])
            page_summary = f"PAGE: {clean_url}\nTITLE: {features['title']}\nDESC: {features['meta_description']}\nHEADINGS: {'; '.join(features['headings'][:8])}\nCONTENT: {features['visible_text'][:3000]}"
            collected_texts.append(page_summary)

            # Check if JS-rendered (under 500 chars visible text)
            if len(features["visible_text"]) < 500:
                logger.info(f"Page text is very brief ({len(features['visible_text'])} chars). Invoking Tavily Extract.")
                tav_content = await tavily_extract_fallback(clean_url)
                if tav_content and len(tav_content) > len(features["visible_text"]):
                    collected_texts.append(f"TAVILY EXTRACT CONTENT:\n{tav_content[:4000]}")

            # Fetch up to 4 internal pages
            links_to_scan = features["internal_links"][:4]
            for link in links_to_scan:
                if link not in pages_scanned:
                    pages_scanned.append(link)
                    sub_html, _, sub_err = await fetch_page_content(client, link)
                    if sub_html:
                        sub_feat = parse_html_features(sub_html, link)
                        schema_entities.extend(sub_feat["json_ld"])
                        sub_text = f"\nPAGE: {link}\nTITLE: {sub_feat['title']}\nCONTENT: {sub_feat['visible_text'][:2000]}"
                        collected_texts.append(sub_text)

    total_combined_text = "\n\n".join(collected_texts)
    # Trim combined text to around 8,000 characters
    if len(total_combined_text) > 8500:
        total_combined_text = total_combined_text[:8500]

    # Summarize extracted JSON-LD schemas
    schema_summary = ""
    if schema_entities:
        schema_summary = f"\nSTRUCTURED SCHEMA DATA:\n{json.dumps(schema_entities[:3], default=str)[:1500]}"

    prompt_instruction = f"""Analyze this website content and extract an accurate Business Profile for AI and local search visibility.

WEBSITE URL: {clean_url}

WEBSITE EXTRACTED CONTENT:
{total_combined_text}
{schema_summary}

TASK:
Identify exactly what this business is, what it offers, and where it is physically located.
Return ONLY a valid JSON object matching this exact schema:
{{
  "business_name": "Official brand or company name",
  "business_type": "Primary category (e.g. Italian Restaurant, IT Consulting Firm, Boutique Dental Clinic, Specialty Coffee Roastery)",
  "offerings": ["Main service 1", "Main service 2", "Main service 3"],
  "signature_products": ["Flagship product or menu item 1", "Flagship product 2"],
  "target_audience": ["Target demographic 1", "Target demographic 2"],
  "location": {{
    "country": "Country name (e.g. India, United States)",
    "city": "City name (e.g. Ahmedabad, San Francisco) or null if purely online",
    "area": "Neighborhood or district (e.g. Prahladnagar, SoMa) or null",
    "address": "Full physical address if found or null",
    "is_online_only": false
  }},
  "price_level": "Price tier e.g. $, $$, $$$ or null",
  "unique_points": ["Key differentiator or unique selling proposition"],
  "keywords": ["Top 6 discovery keywords customers search for this business"],
  "language": "en",
  "confidence": 0.95
}}

RULES:
1. "location.country" and "location.city" are CRITICAL for local search engine queries. Extract them from contact addresses, copyright footers, phone country codes, or schema.
2. If the company operates strictly on the web without physical presence, set "is_online_only": true.
3. If information is uncertain or inferred, adjust "confidence" (between 0.0 and 1.0).
4. Return ONLY valid JSON."""

    try:
        raw_json = await generate_content_safe(prompt_instruction)
        cleaned = clean_json_payload(raw_json)
        parsed = json.loads(cleaned)
        
        loc_data = parsed.get("location", {})
        location_profile = LocationProfile(
            country=loc_data.get("country") or "India",
            city=loc_data.get("city"),
            area=loc_data.get("area"),
            address=loc_data.get("address"),
            is_online_only=bool(loc_data.get("is_online_only", False))
        )
        
        profile = BusinessProfile(
            business_name=parsed.get("business_name") or extract_registered_domain(clean_url).split(".")[0].title(),
            business_type=parsed.get("business_type") or "Business",
            offerings=parsed.get("offerings") or [],
            signature_products=parsed.get("signature_products") or [],
            target_audience=parsed.get("target_audience") or [],
            location=location_profile,
            price_level=parsed.get("price_level"),
            unique_points=parsed.get("unique_points") or [],
            keywords=parsed.get("keywords") or [],
            language=parsed.get("language") or "en",
            confidence=float(parsed.get("confidence", 0.9))
        )

        if profile.confidence < 0.7:
            warnings.append("Low extraction confidence. Please review and refine the business details.")
        if not profile.location.city and not profile.location.is_online_only:
            warnings.append("City could not be detected automatically. Please specify the city for accurate local rank checks.")

        return profile, pages_scanned, warnings

    except Exception as e:
        logger.error(f"Error parsing Gemini profile extraction: {e}")
        warnings.append(f"AI profile extraction encountered an issue: {str(e)[:150]}")
        return _build_fallback_profile(clean_url, warnings, pages_scanned)

def _build_fallback_profile(clean_url: str, warnings: List[str], pages_scanned: Optional[List[str]] = None) -> Tuple[BusinessProfile, List[str], List[str]]:
    domain_name = extract_registered_domain(clean_url).split(".")[0].title()
    warnings.append("Automatic site profile extraction had limited results. Please fill in your business details.")
    fallback = BusinessProfile(
        business_name=domain_name,
        business_type="Services",
        offerings=[],
        signature_products=[],
        target_audience=[],
        location=LocationProfile(country="India", city="Ahmedabad", is_online_only=False),
        confidence=0.4
    )
    return fallback, pages_scanned or [clean_url], warnings
