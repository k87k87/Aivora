from typing import Dict, Any, List
from app.services.audit.checks.technical import BaseCheck

def is_profile_online_only(profile: Any) -> bool:
    if not profile:
        return False
    if hasattr(profile, "location"):
        loc = getattr(profile, "location")
        if loc and getattr(loc, "is_online_only", False):
            return True
    elif isinstance(profile, dict):
        loc = profile.get("location", {})
        if isinstance(loc, dict) and loc.get("is_online_only"):
            return True
    return False

def get_profile_city_and_area(profile: Any) -> (str, str):
    city = ""
    area = ""
    if hasattr(profile, "location"):
        loc = getattr(profile, "location")
        if loc:
            city = getattr(loc, "city", "") or ""
            area = getattr(loc, "area", "") or ""
    elif isinstance(profile, dict):
        loc = profile.get("location", {})
        if isinstance(loc, dict):
            city = loc.get("city") or ""
            area = loc.get("area") or ""
    return city.strip(), area.strip()

class BaseLocalCheck(BaseCheck):
    category = "local"
    affects = ["google", "ai"]

    def is_na(self, profile: Any) -> bool:
        return is_profile_online_only(profile)

    def na_response(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "not_applicable",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "Business operates strictly online without a physical branch; local ranking checks are not applicable.",
            "pages": [],
            "data": {"online_only": True}
        }

class NameAddressPhoneVisibleCheck(BaseLocalCheck):
    id = "name_address_phone_visible"
    title = "Visible Name, Address & Phone (NAP)"
    severity = "critical"
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        if self.is_na(profile):
            return self.na_response()
        
        pages = site_facts.get("pages", [])
        has_phone = any(len(p.get("phones_found", [])) > 0 or len(p.get("tel_links", [])) > 0 for p in pages)
        city, area = get_profile_city_and_area(profile)
        has_geo = any(city.lower() in p.get("visible_text", "").lower() for p in pages) if city else True
        
        if has_phone and has_geo:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Contact telephone and target locality ({city or 'Local'}) are visible on the website.",
                "pages": [p.get("url") for p in pages if p.get("phones_found") or p.get("tel_links")][:3],
                "data": {"phone_found": True, "geo_found": True}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "fail",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "Missing clear, visible contact telephone number or location details on crawled pages, impairing Google Local Pack verification.",
            "pages": [p.get("url") for p in pages[:3]],
            "data": {"phone_found": has_phone, "geo_found": has_geo}
        }

class NapConsistentAcrossPagesCheck(BaseLocalCheck):
    id = "nap_consistent_across_pages"
    title = "Phone & Contact Consistency Across Pages"
    severity = "important"
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        if self.is_na(profile):
            return self.na_response()
            
        pages = site_facts.get("pages", [])
        all_phones = set()
        for p in pages:
            for ph in p.get("phones_found", []):
                cleaned = "".join(c for c in ph if c.isdigit())
                if len(cleaned) >= 8:
                    all_phones.add(cleaned)
                    
        if len(all_phones) <= 1:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Contact telephone numbers are uniform across all crawled pages.",
                "pages": [p.get("url") for p in pages[:3]],
                "data": {"phones_count": len(all_phones)}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"Multiple differing telephone numbers ({len(all_phones)}) detected across pages, which may cause citation confusion.",
            "pages": [p.get("url") for p in pages if p.get("phones_found")],
            "data": {"phones_found": list(all_phones)}
        }

class CityOrAreaInTitleOrH1Check(BaseLocalCheck):
    id = "city_or_area_in_title_or_h1"
    title = "City or Area Mentioned in <title> or <h1>"
    severity = "important"
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        if self.is_na(profile):
            return self.na_response()
            
        city, area = get_profile_city_and_area(profile)
        if not city:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Target business city is not specified in the profile.",
                "pages": [],
                "data": {}
            }
            
        pages = site_facts.get("pages", [])
        matches = []
        for p in pages:
            t = p.get("title", "").lower()
            h1s = " ".join(p.get("h1", [])).lower()
            if (city.lower() in t or city.lower() in h1s) or (area and (area.lower() in t or area.lower() in h1s)):
                matches.append(p.get("url"))
                
        if matches:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Target locality ('{city}') is explicitly featured in the <title> or <h1> of key pages.",
                "pages": matches[:3],
                "data": {"matches": matches}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "fail",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"City or neighborhood ('{city}') is not mentioned in any page <title> or <h1> headline, significantly reducing local search relevance.",
            "pages": [p.get("url") for p in pages[:3]],
            "data": {"city": city, "area": area}
        }

class CityOrAreaInBodyCheck(BaseLocalCheck):
    id = "city_or_area_in_body"
    title = "Geographic Localization in Body Text"
    severity = "important"
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        if self.is_na(profile):
            return self.na_response()
            
        city, area = get_profile_city_and_area(profile)
        if not city:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "unknown",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Target business city is not specified.",
                "pages": [],
                "data": {}
            }
            
        pages = site_facts.get("pages", [])
        found_pages = [p for p in pages if city.lower() in p.get("visible_text", "").lower()]
        
        if found_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Locality name ('{city}') appears naturally in body content across {len(found_pages)} page(s).",
                "pages": [p.get("url") for p in found_pages[:3]],
                "data": {"pages_count": len(found_pages)}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "fail",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": f"Locality name ('{city}') is completely absent from page body copy.",
            "pages": [p.get("url") for p in pages[:3]],
            "data": {"city": city}
        }

class PhoneClickableCheck(BaseLocalCheck):
    id = "phone_clickable"
    title = "Click-to-Call (tel:) Link Support"
    severity = "important"
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        if self.is_na(profile):
            return self.na_response()
            
        pages = site_facts.get("pages", [])
        tel_pages = [p for p in pages if len(p.get("tel_links", [])) > 0]
        
        if tel_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Click-to-call 'tel:' links configured for seamless mobile conversions.",
                "pages": [p.get("url") for p in tel_pages[:3]],
                "data": {"tel_links_found": True}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "No click-to-call 'tel:' anchor links found; mobile users cannot tap to dial instantly.",
            "pages": [p.get("url") for p in pages[:3]],
            "data": {"tel_links_found": False}
        }

class MapPresentCheck(BaseLocalCheck):
    id = "map_present"
    title = "Google Maps Embed or Directions Link"
    severity = "nice"
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        if self.is_na(profile):
            return self.na_response()
            
        pages = site_facts.get("pages", [])
        map_pages = [p for p in pages if p.get("map_embed", False)]
        
        if map_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Interactive Google Maps embed or directions link located on website.",
                "pages": [p.get("url") for p in map_pages],
                "data": {"map_present": True}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "No Google Maps embed or location pin link found on contact or location pages.",
            "pages": [p.get("url") for p in pages[:3]],
            "data": {"map_present": False}
        }

class OpeningHoursPresentCheck(BaseLocalCheck):
    id = "opening_hours_present"
    title = "Operating / Opening Hours Display"
    severity = "important"
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        if self.is_na(profile):
            return self.na_response()
            
        pages = site_facts.get("pages", [])
        hours_pages = [p for p in pages if p.get("opening_hours_present", False)]
        
        if hours_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Business operating hours found clearly specified in text.",
                "pages": [p.get("url") for p in hours_pages],
                "data": {"hours_present": True}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "No clear opening/operating hours text detected on website, which reduces Google Maps match quality.",
            "pages": [p.get("url") for p in pages[:3]],
            "data": {"hours_present": False}
        }

class GbpLinkPresentCheck(BaseLocalCheck):
    id = "gbp_link_present"
    title = "Google Business Profile (GBP) Direct Link"
    severity = "nice"
    effort = "minutes"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        if self.is_na(profile):
            return self.na_response()
            
        pages = site_facts.get("pages", [])
        gbp_pages = [p for p in pages if p.get("gbp_link", False)]
        
        if gbp_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": "Direct link connecting website to Google Business Profile verified.",
                "pages": [p.get("url") for p in gbp_pages],
                "data": {"gbp_link_present": True}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "No direct link to your Google Business Profile page or Google Maps review page found.",
            "pages": [p.get("url") for p in pages[:3]],
            "data": {"gbp_link_present": False}
        }

class ReviewsOrTestimonialsCheck(BaseLocalCheck):
    id = "reviews_or_testimonials"
    title = "Customer Reviews & Social Proof Signals"
    severity = "important"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        if self.is_na(profile):
            return self.na_response()
            
        pages = site_facts.get("pages", [])
        review_pages = [p for p in pages if p.get("reviews_present", False)]
        
        if review_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Customer reviews, ratings or testimonial endorsements detected on {len(review_pages)} page(s).",
                "pages": [p.get("url") for p in review_pages[:3]],
                "data": {"reviews_found": True}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "warn",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "No visible customer testimonials or review snippets detected; social proof signals strengthen AI recommendations.",
            "pages": [p.get("url") for p in pages[:3]],
            "data": {"reviews_found": False}
        }

class ContactPageExistsCheck(BaseLocalCheck):
    id = "contact_page_exists"
    title = "Dedicated Contact / Location Page"
    severity = "important"
    affects = ["google", "ai"]
    effort = "hour"

    def evaluate(self, site_facts: Dict[str, Any], profile: Any, run_summary: Any = None) -> Dict[str, Any]:
        if self.is_na(profile):
            return self.na_response()
            
        pages = site_facts.get("pages", [])
        contact_pages = [p for p in pages if any(k in p.get("url", "").lower() for k in ("contact", "location", "find-us"))]
        
        if contact_pages:
            return {
                "id": self.id,
                "category": self.category,
                "title": self.title,
                "status": "pass",
                "severity": self.severity,
                "affects": self.affects,
                "effort": self.effort,
                "evidence": f"Dedicated Contact or Location page identified at {contact_pages[0].get('url')}.",
                "pages": [p.get("url") for p in contact_pages],
                "data": {"contact_page": contact_pages[0].get("url")}
            }
        return {
            "id": self.id,
            "category": self.category,
            "title": self.title,
            "status": "fail",
            "severity": self.severity,
            "affects": self.affects,
            "effort": self.effort,
            "evidence": "No dedicated Contact or Location page was discovered during the crawl.",
            "pages": [],
            "data": {"contact_page_found": False}
        }
