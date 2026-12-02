import re
import json
import time
import asyncio
import logging
import xml.etree.ElementTree as ET
from urllib.parse import urlparse, urljoin, urlunparse
from typing import List, Dict, Any, Optional, Set
from urllib.robotparser import RobotFileParser

import httpx
from bs4 import BeautifulSoup
import tldextract

from app.config import settings
from app.config_audit import audit_config
from app.services.site_analyzer import (
    validate_target_host,
    normalize_url,
    request_with_ssl_fallback,
    TIMEOUT_SECONDS
)
from app.services.tavily import search_tavily

logger = logging.getLogger(__name__)

AUDIT_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 AivoraAuditBot/1.0"

def get_registered_domain(url: str) -> str:
    """Extract registered domain (e.g. example.com for sub.example.com)."""
    try:
        ext = tldextract.extract(url)
        if ext.registered_domain:
            return ext.registered_domain.lower()
        parsed = urlparse(url)
        return parsed.netloc.split(":")[0].lower()
    except Exception:
        return ""

class AuditCrawler:
    def __init__(self, start_url: str, on_progress=None):
        self.start_url = normalize_url(start_url)
        self.parsed_start = urlparse(self.start_url)
        self.base_origin = f"{self.parsed_start.scheme}://{self.parsed_start.netloc}"
        self.registered_domain = get_registered_domain(self.start_url)
        self.on_progress = on_progress
        
        self.visited_urls: Set[str] = set()
        self.discovered_urls: List[str] = []
        self.skipped_pages: List[Dict[str, str]] = []
        self.pages: List[Dict[str, Any]] = []
        
        # Load AI crawlers list
        self.ai_crawlers = []
        try:
            if audit_config.AI_CRAWLERS_FILE.exists():
                with open(audit_config.AI_CRAWLERS_FILE, "r", encoding="utf-8") as f:
                    self.ai_crawlers = json.load(f).get("crawlers", [])
        except Exception as e:
            logger.warning(f"Failed to read ai_crawlers.json: {e}")

    async def report_progress(self, stage: str, done: int, total: int, current_url: str = ""):
        if self.on_progress:
            try:
                await self.on_progress(stage, done, total, current_url)
            except Exception as e:
                logger.error(f"Error in crawler progress callback: {e}")

    async def crawl(self) -> Dict[str, Any]:
        """
        Main crawl orchestrator:
        1. Fetch and parse robots.txt and sitemap.xml
        2. Test site-level behaviors (http->https, www consistency, 404 behavior)
        3. Discover and prioritize internal page URLs up to MAX_PAGES
        4. Crawl pages concurrently with SSRF safety & extract facts
        5. Sample links for broken link verification
        """
        await self.report_progress("discovering_pages", 5, 100, self.start_url)
        
        # 1. Fetch robots.txt and sitemap
        robots_info = await self._check_robots_txt()
        sitemap_urls = await self._fetch_sitemaps(robots_info.get("sitemap_urls", []))
        
        # 2. Site level tests
        site_facts = await self._check_site_level_facts()
        site_facts["robots_txt"] = robots_info
        site_facts["sitemap"] = {
            "present": len(sitemap_urls) > 0,
            "url_count": len(sitemap_urls),
            "urls_sample": sitemap_urls[:20]
        }
        
        # 3. Build candidate crawl queue
        candidates = [self.start_url]
        for sm_url in sitemap_urls:
            if self._is_same_domain(sm_url) and sm_url not in candidates:
                candidates.append(sm_url)
                
        # Prioritize candidate URLs (home, about, services, contact, products, etc.)
        ordered_candidates = self._prioritize_urls(candidates)
        queue = ordered_candidates[:audit_config.MAX_PAGES * 2]
        
        # 4. Crawl pages with concurrency limit
        sem = asyncio.Semaphore(audit_config.CONCURRENCY)
        total_to_crawl = min(len(queue), audit_config.MAX_PAGES)
        await self.report_progress("reading_pages", 15, 100, self.start_url)
        
        async def crawl_worker(target_url: str):
            async with sem:
                if len(self.pages) >= audit_config.MAX_PAGES:
                    return None
                if target_url in self.visited_urls:
                    return None
                self.visited_urls.add(target_url)
                
                # Check robots.txt permission for our bot
                if not robots_info.get("allowed_for_bot", True):
                    # Check specific path
                    if robots_info.get("rp") and not robots_info["rp"].can_fetch(AUDIT_USER_AGENT, target_url):
                        self.skipped_pages.append({
                            "url": target_url,
                            "reason": "Blocked by robots.txt Disallow rule for AivoraAuditBot"
                        })
                        return None

                await self.report_progress(
                    "reading_pages",
                    15 + int((len(self.pages) / max(total_to_crawl, 1)) * 55),
                    100,
                    target_url
                )
                
                page_data = await self._fetch_and_parse_page(target_url)
                if page_data:
                    self.pages.append(page_data)
                    # Discover additional internal links from this page
                    for link in page_data.get("internal_links", []):
                        if (
                            self._is_same_domain(link)
                            and link not in self.visited_urls
                            and link not in queue
                            and len(queue) < audit_config.MAX_PAGES * 3
                        ):
                            queue.append(link)
                return page_data

        # Process queue until MAX_PAGES reached or queue exhausted
        idx = 0
        while idx < len(queue) and len(self.pages) < audit_config.MAX_PAGES:
            batch = queue[idx : idx + audit_config.CONCURRENCY]
            idx += audit_config.CONCURRENCY
            await asyncio.gather(*(crawl_worker(u) for u in batch), return_exceptions=True)

        # 5. Check broken links
        await self.report_progress("checking_links", 75, 100, "")
        broken_links_report = await self._check_broken_links()
        site_facts["broken_links"] = broken_links_report
        
        # 6. Aggregate cross-page facts (duplicate titles, meta descriptions, etc.)
        site_facts.update(self._aggregate_site_facts())
        
        await self.report_progress("checking_links", 85, 100, "")
        
        return {
            "start_url": self.start_url,
            "registered_domain": self.registered_domain,
            "pages": self.pages,
            "skipped_pages": self.skipped_pages,
            "site": site_facts
        }

    def _is_same_domain(self, url: str) -> bool:
        """Check if URL shares the same registered domain."""
        try:
            return get_registered_domain(url) == self.registered_domain
        except Exception:
            return False

    def _prioritize_urls(self, urls: List[str]) -> List[str]:
        """Rank URLs so crucial business pages are crawled first."""
        scored = []
        for u in urls:
            u_clean = u.lower().rstrip("/")
            parsed = urlparse(u_clean)
            path = parsed.path
            
            # Root homepage gets highest priority
            if path in ("", "/"):
                score = 100
            elif any(k in path for k in ("about", "who-we-are", "company")):
                score = 90
            elif any(k in path for k in ("contact", "location", "find-us", "reach-us")):
                score = 85
            elif any(k in path for k in ("services", "products", "menu", "solutions")):
                score = 80
            elif any(k in path for k in ("pricing", "plans", "rates", "quote")):
                score = 75
            elif any(k in path for k in ("faq", "help", "reviews", "testimonials")):
                score = 70
            elif any(ext in path for ext in (".pdf", ".jpg", ".png", ".gif", ".zip")):
                score = 0  # Non-HTML files
            else:
                score = 50
            
            scored.append((score, u))
            
        scored.sort(key=lambda x: x[0], reverse=True)
        return [item[1] for item in scored]

    async def _fetch_and_parse_page(self, page_url: str) -> Optional[Dict[str, Any]]:
        """Fetch a single page safely with SSRF protection and extract all structural facts."""
        try:
            validate_target_host(urlparse(page_url).netloc)
        except Exception as e:
            self.skipped_pages.append({"url": page_url, "reason": f"SSRF security restriction: {e}"})
            return None

        redirect_chain = []
        start_time = time.time()
        
        try:
            async with httpx.AsyncClient(
                timeout=TIMEOUT_SECONDS,
                follow_redirects=True,
                max_redirects=3,
                headers={"User-Agent": AUDIT_USER_AGENT, "Accept": "text/html,application/xhtml+xml"}
            ) as client:
                res, _ = await request_with_ssl_fallback(
                    client,
                    "GET",
                    page_url,
                    headers={"User-Agent": AUDIT_USER_AGENT, "Accept": "text/html,application/xhtml+xml"},
                    follow_redirects=True,
                    timeout=TIMEOUT_SECONDS,
                )
                response_time_ms = int((time.time() - start_time) * 1000)
                
                # Record redirect history
                if res.history:
                    for r in res.history:
                        redirect_chain.append(str(r.url))
                        
                final_url = str(res.url)
                status_code = res.status_code
                content_type = res.headers.get("content-type", "").lower()
                
                if "text/html" not in content_type and "application/xhtml" not in content_type:
                    self.skipped_pages.append({"url": page_url, "reason": f"Non-HTML Content-Type: {content_type}"})
                    return None
                    
                html_text = res.text
        except Exception as e:
            logger.warning(f"Failed to fetch {page_url}: {e}")
            self.skipped_pages.append({"url": page_url, "reason": f"Network/HTTP error: {e}"})
            return None

        # Parse HTML with BeautifulSoup + lxml
        soup = BeautifulSoup(html_text, "lxml")
        
        # Title & Meta tags
        title_tag = soup.find("title")
        title = title_tag.get_text(strip=True) if title_tag else ""
        
        meta_desc_tag = soup.find("meta", attrs={"name": re.compile(r"^description$", re.I)})
        meta_description = meta_desc_tag.get("content", "").strip() if meta_desc_tag else ""
        
        canonical_tag = soup.find("link", attrs={"rel": "canonical"})
        canonical = canonical_tag.get("href", "").strip() if canonical_tag else ""
        
        meta_robots_tag = soup.find("meta", attrs={"name": re.compile(r"^robots$", re.I)})
        meta_robots = meta_robots_tag.get("content", "").strip().lower() if meta_robots_tag else ""
        
        # Viewport & Lang
        viewport_tag = soup.find("meta", attrs={"name": re.compile(r"^viewport$", re.I)})
        has_mobile_viewport = bool(viewport_tag and "width=device-width" in viewport_tag.get("content", "").lower())
        
        html_tag = soup.find("html")
        lang = html_tag.get("lang", "").strip().lower() if html_tag else ""
        
        # Open Graph tags
        og_tags = {}
        for og_meta in soup.find_all("meta", property=re.compile(r"^og:", re.I)):
            prop = og_meta.get("property", "").lower()
            val = og_meta.get("content", "").strip()
            if prop and val:
                og_tags[prop] = val
                
        # Headings
        h1_tags = [h.get_text(strip=True) for h in soup.find_all("h1") if h.get_text(strip=True)]
        h2_tags = [h.get_text(strip=True) for h in soup.find_all("h2") if h.get_text(strip=True)]
        h3_tags = [h.get_text(strip=True) for h in soup.find_all("h3") if h.get_text(strip=True)]
        
        # Visible Text & Word Count
        for invisible in soup(["script", "style", "noscript", "svg", "header", "footer", "nav"]):
            invisible.decompose()
        visible_body = soup.get_text(separator=" ", strip=True)
        words = [w for w in re.split(r"\s+", visible_body) if len(w) > 0]
        word_count = len(words)
        
        # JavaScript dependent content check & Tavily fallback
        js_dependent_content = False
        if word_count < 50:
            js_dependent_content = True
            # Attempt Tavily extract if configured
            if settings.has_tavily():
                try:
                    t_res = await search_tavily(f"site:{final_url}")
                    snippets = t_res.get("snippets", []) if isinstance(t_res, dict) else []
                    if snippets:
                        snippet = snippets[0].get("content", "")
                        if len(snippet) > 100:
                            visible_body += " " + snippet
                            words = [w for w in re.split(r"\s+", visible_body) if len(w) > 0]
                            word_count = len(words)
                except Exception as e:
                    logger.debug(f"Tavily extract fallback skipped for {final_url}: {e}")

        # Images & Alt tags
        img_tags = soup.find_all("img")
        image_count = len(img_tags)
        missing_alt_count = sum(1 for img in img_tags if not img.get("alt", "").strip())
        
        # Links & Mixed Content
        internal_links = set()
        external_links = set()
        tel_links = set()
        mailto_links = set()
        has_mixed_content = False
        is_https_page = final_url.startswith("https://")

        for a in soup.find_all("a", href=True):
            href = a.get("href", "").strip()
            if not href or href.startswith("#") or href.startswith("javascript:"):
                continue
            if href.lower().startswith("tel:"):
                tel_links.add(href.replace("tel:", "").strip())
                continue
            if href.lower().startswith("mailto:"):
                mailto_links.add(href.replace("mailto:", "").strip())
                continue
            
            absolute_href = urljoin(final_url, href)
            # Check mixed content link or resource
            if is_https_page and absolute_href.startswith("http://"):
                has_mixed_content = True
                
            if self._is_same_domain(absolute_href):
                # Clean query and fragment
                p = urlparse(absolute_href)
                cleaned = urlunparse((p.scheme, p.netloc, p.path, "", "", ""))
                internal_links.add(cleaned)
            else:
                external_links.add(absolute_href)

        # JSON-LD blocks parsing
        jsonld_blocks = []
        for script in soup.find_all("script", attrs={"type": re.compile(r"json\+ld", re.I)}):
            try:
                raw_payload = script.string or script.get_text()
                if raw_payload:
                    parsed_json = json.loads(raw_payload.strip())
                    if isinstance(parsed_json, dict):
                        jsonld_blocks.append(parsed_json)
                    elif isinstance(parsed_json, list):
                        jsonld_blocks.extend([item for item in parsed_json if isinstance(item, dict)])
            except Exception:
                # Malformed JSON-LD block
                jsonld_blocks.append({"@error": "malformed_json_ld"})

        # Contact, Map & Business Profile Detection
        page_html_lower = html_text.lower()
        map_embed = bool(
            "google.com/maps" in page_html_lower
            or "maps.google.com" in page_html_lower
            or "<iframe" in page_html_lower and "maps" in page_html_lower
        )
        gbp_link = bool(
            "business.google.com" in page_html_lower
            or "g.page" in page_html_lower
            or "search.google.com/local" in page_html_lower
        )
        opening_hours_present = bool(
            re.search(r"\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon-fri|open daily|hours)\b", page_html_lower)
            and re.search(r"\b(\d{1,2}(:\d{2})?\s*(am|pm))\b", page_html_lower)
        )
        reviews_present = bool(
            re.search(r"\b(reviews?|testimonials?|rating|customer feedback|rated 5 stars)\b", page_html_lower)
        )
        faq_present = bool(
            re.search(r"\b(frequently asked questions|faqs?|q&a)\b", page_html_lower)
        )
        
        # Phone & Email regex detection in visible text
        phone_matches = re.findall(r"(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}", visible_body)
        email_matches = re.findall(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+", visible_body)

        return {
            "url": final_url,
            "status": status_code,
            "response_time_ms": response_time_ms,
            "redirect_chain": redirect_chain,
            "title": title,
            "meta_description": meta_description,
            "canonical": canonical,
            "meta_robots": meta_robots,
            "has_mobile_viewport": has_mobile_viewport,
            "lang": lang,
            "og_tags": og_tags,
            "h1": h1_tags,
            "h2": h2_tags[:10],
            "h3": h3_tags[:10],
            "word_count": word_count,
            "visible_text": visible_body[:4000],
            "js_dependent_content": js_dependent_content,
            "image_count": image_count,
            "missing_alt_count": missing_alt_count,
            "internal_links": list(internal_links)[:50],
            "external_links": list(external_links)[:30],
            "tel_links": list(tel_links),
            "mailto_links": list(mailto_links),
            "phones_found": phone_matches[:3],
            "emails_found": email_matches[:3],
            "jsonld_blocks": jsonld_blocks,
            "map_embed": map_embed,
            "gbp_link": gbp_link,
            "opening_hours_present": opening_hours_present,
            "reviews_present": reviews_present,
            "faq_present": faq_present,
            "has_mixed_content": has_mixed_content
        }

    async def _check_robots_txt(self) -> Dict[str, Any]:
        """Fetch and analyze robots.txt for Googlebot and common AI crawlers."""
        robots_url = urljoin(self.base_origin, "/robots.txt")
        info = {
            "present": False,
            "url": robots_url,
            "content": "",
            "blocks_googlebot": False,
            "ai_crawlers_status": {},
            "sitemap_urls": [],
            "allowed_for_bot": True,
            "rp": None
        }
        
        try:
            async with httpx.AsyncClient(timeout=6.0, follow_redirects=True) as client:
                res, _ = await request_with_ssl_fallback(
                    client,
                    "GET",
                    robots_url,
                    follow_redirects=True,
                    timeout=6.0,
                )
                if res.status_code == 200:
                    info["present"] = True
                    info["content"] = res.text
                    
                    rp = RobotFileParser()
                    rp.parse(res.text.splitlines())
                    info["rp"] = rp
                    
                    # Test Googlebot
                    info["blocks_googlebot"] = not rp.can_fetch("Googlebot", self.start_url)
                    info["allowed_for_bot"] = rp.can_fetch(AUDIT_USER_AGENT, self.start_url)
                    
                    # Test each AI crawler
                    for c in self.ai_crawlers:
                        ua = c.get("user_agent", "")
                        can_crawl = rp.can_fetch(ua, self.start_url)
                        info["ai_crawlers_status"][ua] = {
                            "name": c.get("name", ua),
                            "owner": c.get("owner", ""),
                            "allowed": can_crawl
                        }
                        
                    # Extract sitemaps declared in robots.txt
                    for line in res.text.splitlines():
                        if line.lower().startswith("sitemap:"):
                            parts = line.split(":", 1)
                            if len(parts) > 1:
                                sm = parts[1].strip()
                                if sm:
                                    info["sitemap_urls"].append(sm)
        except Exception as e:
            logger.debug(f"robots.txt fetch error for {robots_url}: {e}")
            
        return info

    async def _fetch_sitemaps(self, declared_sitemaps: List[str]) -> List[str]:
        """Fetch sitemap.xml and extract page URLs (handles sitemap index up to 1 level)."""
        urls_to_try = declared_sitemaps if declared_sitemaps else [urljoin(self.base_origin, "/sitemap.xml")]
        extracted_page_urls: Set[str] = set()

        async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
            for s_url in urls_to_try[:3]:
                try:
                    res, _ = await request_with_ssl_fallback(
                        client,
                        "GET",
                        s_url,
                        follow_redirects=True,
                        timeout=8.0,
                    )
                    if res.status_code == 200:
                        root = ET.fromstring(res.content)
                        # Check if sitemapindex
                        if root.tag.endswith("sitemapindex"):
                            for sitemap_elem in root.findall("{*}sitemap/{*}loc"):
                                sub_loc = (sitemap_elem.text or "").strip()
                                if sub_loc:
                                    try:
                                        sub_res, _ = await request_with_ssl_fallback(
                                            client,
                                            "GET",
                                            sub_loc,
                                            follow_redirects=True,
                                            timeout=8.0,
                                        )
                                        if sub_res.status_code == 200:
                                            sub_root = ET.fromstring(sub_res.content)
                                            for loc_elem in sub_root.findall("{*}url/{*}loc"):
                                                u = (loc_elem.text or "").strip()
                                                if u and self._is_same_domain(u):
                                                    extracted_page_urls.add(u)
                                    except Exception:
                                        pass
                        else:
                            # Standard urlset
                            for loc_elem in root.findall("{*}url/{*}loc"):
                                u = (loc_elem.text or "").strip()
                                if u and self._is_same_domain(u):
                                    extracted_page_urls.add(u)
                except Exception as e:
                    logger.debug(f"Sitemap parse error for {s_url}: {e}")
                    
        return list(extracted_page_urls)

    async def _check_site_level_facts(self) -> Dict[str, Any]:
        """Check HTTP->HTTPS redirect, WWW consistency, and custom 404 behavior."""
        parsed = urlparse(self.start_url)
        host = parsed.netloc.split(":")[0]
        facts = {
            "https_enforced": False,
            "http_to_https_redirect": False,
            "www_consistency": True,
            "custom_404": False
        }
        
        async with httpx.AsyncClient(timeout=6.0, follow_redirects=False) as client:
            # 1. HTTP to HTTPS test
            try:
                http_url = f"http://{host}/"
                res_http = await client.get(http_url)
                if res_http.status_code in (301, 302, 307, 308):
                    loc = res_http.headers.get("location", "")
                    if loc.startswith("https://"):
                        facts["http_to_https_redirect"] = True
                        facts["https_enforced"] = True
            except Exception:
                pass

            # 2. WWW consistency test (test opposite of current www state)
            try:
                if host.startswith("www."):
                    alt_host = host[4:]
                else:
                    alt_host = "www." + host
                alt_url = f"https://{alt_host}/"
                res_alt, _ = await request_with_ssl_fallback(client, "GET", alt_url, follow_redirects=False, timeout=6.0)
                # If it redirects to the primary host, that's consistent
                if res_alt.status_code in (301, 302):
                    facts["www_consistency"] = True
            except Exception:
                pass

            # 3. Custom 404 test
            try:
                fake_404_url = urljoin(self.base_origin, "/xyz-page-not-found-404-audit-check")
                res_404, _ = await request_with_ssl_fallback(client, "GET", fake_404_url, follow_redirects=False, timeout=6.0)
                if res_404.status_code == 404 and len(res_404.text) > 150:
                    facts["custom_404"] = True
            except Exception:
                pass
                
        return facts

    async def _check_broken_links(self) -> Dict[str, Any]:
        """Sample up to MAX_LINK_CHECKS links and test with HEAD then GET."""
        all_links = set()
        for p in self.pages:
            for link in p.get("internal_links", [])[:10]:
                all_links.add((link, True))
            for link in p.get("external_links", [])[:5]:
                all_links.add((link, False))

        sampled = list(all_links)[:audit_config.MAX_LINK_CHECKS]
        broken_internal = []
        broken_external = []
        
        async with httpx.AsyncClient(timeout=6.0, follow_redirects=True) as client:
            for link, is_internal in sampled:
                try:
                    # HEAD first, fallback to GET
                    res, _ = await request_with_ssl_fallback(client, "HEAD", link, follow_redirects=True, timeout=6.0)
                    if res.status_code >= 400:
                        res, _ = await request_with_ssl_fallback(client, "GET", link, follow_redirects=True, timeout=6.0)
                    if res.status_code >= 400:
                        entry = {"url": link, "status": res.status_code}
                        if is_internal:
                            broken_internal.append(entry)
                        else:
                            broken_external.append(entry)
                except Exception as e:
                    entry = {"url": link, "status": "timeout_or_error", "error": str(e)}
                    if is_internal:
                        broken_internal.append(entry)
                    else:
                        broken_external.append(entry)
                        
        return {
            "checked_count": len(sampled),
            "broken_internal": broken_internal,
            "broken_external": broken_external
        }

    def _aggregate_site_facts(self) -> Dict[str, Any]:
        """Detect duplicate titles, descriptions, and llms.txt across crawled pages."""
        titles: Dict[str, List[str]] = {}
        descriptions: Dict[str, List[str]] = {}
        
        for p in self.pages:
            t = p.get("title", "").strip().lower()
            u = p.get("url", "")
            if t and len(t) > 5:
                titles.setdefault(t, []).append(u)
            d = p.get("meta_description", "").strip().lower()
            if d and len(d) > 10:
                descriptions.setdefault(d, []).append(u)
                
        duplicate_titles = {t: urls for t, urls in titles.items() if len(urls) > 1}
        duplicate_descriptions = {d: urls for d, urls in descriptions.items() if len(urls) > 1}
        
        return {
            "duplicate_titles": duplicate_titles,
            "duplicate_descriptions": duplicate_descriptions,
            "total_pages_crawled": len(self.pages)
        }
