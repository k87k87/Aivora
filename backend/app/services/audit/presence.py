import json
import logging
from typing import Dict, Any, List, Optional
from urllib.parse import urlparse

from app.config_audit import audit_config
from app.services.serper import fetch_serper_page
from app.services.gemini import generate_content_safe, clean_json_payload
from app.services.matcher import extract_clean_domain

logger = logging.getLogger(__name__)

class PresenceAuditService:
    def __init__(self, profile: Any):
        self.profile = profile
        self.b_name = getattr(profile, "business_name", None) or getattr(profile, "name", "Business")
        self.b_type = getattr(profile, "business_type", None) or getattr(profile, "type", "Business")
        
        loc = getattr(profile, "location", None)
        self.city = getattr(loc, "city", "") if loc else (profile.get("location", {}).get("city", "") if isinstance(profile, dict) else "")
        self.country = getattr(loc, "country", "India") if loc else (profile.get("location", {}).get("country", "India") if isinstance(profile, dict) else "India")
        self.country_code = getattr(loc, "country_code", "in") if loc else (profile.get("location", {}).get("country_code", "in") if isinstance(profile, dict) else "in")
        self.area = getattr(loc, "area", "") if loc else (profile.get("location", {}).get("area", "") if isinstance(profile, dict) else "")

        # Load directory domains mapping
        self.dir_domains = {}
        try:
            if audit_config.DIRECTORY_DOMAINS_FILE.exists():
                with open(audit_config.DIRECTORY_DOMAINS_FILE, "r", encoding="utf-8") as f:
                    self.dir_domains = json.load(f)
        except Exception as e:
            logger.warning(f"Error reading directory_domains.json: {e}")

    def _classify_domain(self, domain: str) -> str:
        d = domain.lower()
        for cat, domains in self.dir_domains.items():
            if any(d == target or d.endswith("." + target) for target in domains):
                return cat
        return "other"

    async def run(self) -> Dict[str, Any]:
        """Execute 1 to 2 targeted searches to audit brand digital presence."""
        query1 = f"{self.b_name} {self.city}".strip()
        serper_res1 = await fetch_serper_page(
            prompt=query1,
            country_code=self.country_code or "in",
            city=self.city,
            country=self.country,
            page=1
        )

        kg = serper_res1.get("knowledgeGraph", {})
        places = serper_res1.get("places", [])
        organic = serper_res1.get("organic", [])

        # Categorize discovered URLs
        directories_found = []
        social_found = []
        reviews_found = []
        possible_websites = []

        for o in organic:
            link = o.get("link", "")
            title = o.get("title", "")
            dom = extract_clean_domain(link)
            cat = self._classify_domain(dom)
            
            entry = {"title": title, "url": link, "domain": dom}
            if cat == "directories":
                directories_found.append(entry)
            elif cat == "social":
                social_found.append(entry)
            elif cat == "reviews":
                reviews_found.append(entry)
            elif cat == "maps":
                pass
            else:
                # Potential own website found
                if self.b_name.replace(" ", "").lower() in dom:
                    possible_websites.append(entry)

        # Google Business Profile presence
        gbp_found = False
        rating = None
        reviews_count = None
        gbp_title = ""

        if places:
            for p in places:
                p_title = p.get("title", "")
                if self.b_name.lower() in p_title.lower() or p_title.lower() in self.b_name.lower():
                    gbp_found = True
                    gbp_title = p_title
                    rating = p.get("rating")
                    reviews_count = p.get("ratingCount")
                    break

        if not gbp_found and kg:
            if self.b_name.lower() in kg.get("title", "").lower():
                gbp_found = True
                gbp_title = kg.get("title", "")
                rating = kg.get("rating")
                reviews_count = kg.get("ratingCount")

        # Compile structured presence findings
        findings = [
            {
                "id": "google_business_profile_found",
                "category": "local",
                "title": "Google Business Profile Verification",
                "status": "pass" if gbp_found else "fail",
                "severity": "critical",
                "affects": ["google", "ai"],
                "effort": "hour",
                "evidence": f"Google Business Profile verified for '{gbp_title}'" + (f" (Rating: {rating}★, {reviews_count} reviews)" if rating else ".") if gbp_found else f"No verified Google Business Profile found for '{self.b_name}' in {self.city}.",
                "pages": [],
                "data": {"gbp_found": gbp_found, "rating": rating, "reviews_count": reviews_count}
            },
            {
                "id": "directory_listings_found",
                "category": "local",
                "title": "Local Business Directory Citations",
                "status": "pass" if len(directories_found) >= 2 else ("warn" if len(directories_found) == 1 else "fail"),
                "severity": "important",
                "affects": ["google", "ai"],
                "effort": "hour",
                "evidence": f"Found {len(directories_found)} directory citation(s) ({', '.join(d['domain'] for d in directories_found[:3])})." if directories_found else "No listings found on major business directories (Justdial, Sulekha, YellowPages).",
                "pages": [d["url"] for d in directories_found[:5]],
                "data": {"directories": directories_found}
            },
            {
                "id": "social_profiles_found",
                "category": "onpage",
                "title": "Official Brand Social Presence",
                "status": "pass" if len(social_found) >= 1 else "warn",
                "severity": "important",
                "affects": ["ai"],
                "effort": "minutes",
                "evidence": f"Discovered {len(social_found)} social brand channel(s): {', '.join(s['domain'] for s in social_found[:3])}." if social_found else "No branded social media profiles (LinkedIn, Facebook, Instagram) identified.",
                "pages": [s["url"] for s in social_found[:4]],
                "data": {"social": social_found}
            },
            {
                "id": "possible_own_website_found",
                "category": "technical",
                "title": "Dedicated Website Ownership",
                "status": "warn" if possible_websites else "fail",
                "severity": "critical",
                "affects": ["google", "ai"],
                "effort": "developer",
                "evidence": f"Discovered a potential matching website: {possible_websites[0]['url']}. Confirm and link this URL to run a deep technical crawl." if possible_websites else "No registered website found for this business. Having your own website is the single most critical factor for permanent organic rankings.",
                "pages": [p["url"] for p in possible_websites],
                "data": {"possible_websites": possible_websites}
            }
        ]

        # Generate Grounded Plan and Draft Copy with Gemini
        drafts = await self._generate_presence_drafts(gbp_found, directories_found)

        return {
            "summary": f"Digital presence audit for {self.b_name} in {self.city or 'Local'}.",
            "gbp": {"found": gbp_found, "title": gbp_title, "rating": rating, "reviews_count": reviews_count},
            "directories": directories_found,
            "social": social_found,
            "reviews": reviews_found,
            "possible_websites": possible_websites,
            "findings": findings,
            "drafts": drafts
        }

    async def _generate_presence_drafts(self, gbp_found: bool, directories: List[Dict[str, Any]]) -> Dict[str, Any]:
        """Draft grounded About text, service list, and starter FAQs with Gemini."""
        offerings = getattr(self.profile, "offerings", None) or []
        system_instruction = (
            "You are a local business SEO consultant. Write a clear, professional improvement roadmap and draft copy "
            "for a business that currently has no dedicated website. Use ONLY the real business name, category, and locality provided. "
            "Return a JSON object containing: "
            "action_plan (array of strings with steps to get online), "
            "draft_about (grounded about-us narrative, 100-150 words), "
            "draft_services (array of 3-5 concise bullet descriptions), "
            "draft_faqs (array of 3 objects with question and answer)."
        )
        user_prompt = json.dumps({
            "business_name": self.b_name,
            "business_type": self.b_type,
            "locality": f"{self.area}, {self.city}, {self.country}".strip(", "),
            "offerings": offerings[:5],
            "has_gbp": gbp_found
        })

        try:
            raw = await generate_content_safe(
                contents=[user_prompt],
                system_instruction=system_instruction,
                json_mode=True
            )
            if raw:
                cleaned = clean_json_payload(raw)
                return json.loads(cleaned)
        except Exception as e:
            logger.warning(f"Error generating presence drafts with Gemini: {e}")

        # Deterministic fallback
        return {
            "action_plan": [
                f"1. Claim or update your Google Business Profile for {self.b_name}.",
                "2. Create a clean 1-page modern website with your primary services and contact information.",
                "3. Ensure your phone number, address, and name are listed consistently across top local directories."
            ],
            "draft_about": f"{self.b_name} provides premier {self.b_type} solutions in {self.city or 'your area'}. Dedicated to exceptional service, quality results, and client satisfaction.",
            "draft_services": [f"{self.b_type} consulting and service execution" for _ in range(1)],
            "draft_faqs": [
                {
                    "question": f"Where is {self.b_name} located?",
                    "answer": f"{self.b_name} operates in {self.city or 'the local area'}, offering reliable {self.b_type} services."
                }
            ]
        }
