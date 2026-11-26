import json
from typing import Dict, Any, List, Optional

def build_deterministic_jsonld(
    profile: Any,
    website_url: Optional[str] = None,
    crawled_pages: Optional[List[Dict[str, Any]]] = None
) -> Dict[str, Any]:
    """
    Builds a clean Schema.org JSON-LD dictionary deterministically from
    known profile and crawled facts. NEVER invents fake numbers or addresses.
    Includes a list of missing_fields so the user knows what to fill in.
    """
    b_name = getattr(profile, "business_name", None) or getattr(profile, "name", None) or "Business"
    b_type = getattr(profile, "business_type", None) or getattr(profile, "type", None) or "LocalBusiness"
    
    # Map common business types to schema types
    type_lower = b_type.lower()
    if any(k in type_lower for k in ("cafe", "coffee")):
        schema_type = "CafeOrCoffeeShop"
    elif any(k in type_lower for k in ("restaurant", "dining", "bistro")):
        schema_type = "Restaurant"
    elif any(k in type_lower for k in ("dentist", "dental")):
        schema_type = "Dentist"
    elif any(k in type_lower for k in ("hotel", "resort", "inn")):
        schema_type = "Hotel"
    elif any(k in type_lower for k in ("software", "it", "tech", "consulting", "agency")):
        schema_type = "ProfessionalService"
    elif any(k in type_lower for k in ("store", "shop", "retail")):
        schema_type = "Store"
    else:
        schema_type = "LocalBusiness"

    loc = getattr(profile, "location", None)
    country = getattr(loc, "country", None) if loc else getattr(profile, "country", None)
    city = getattr(loc, "city", None) if loc else getattr(profile, "city", None)
    area = getattr(loc, "area", None) if loc else getattr(profile, "area", None)
    address = getattr(loc, "address", None) if loc else None
    
    offerings = getattr(profile, "offerings", None) or []
    
    # Look for telephone or images discovered during crawl
    detected_phone = None
    detected_images = []
    if crawled_pages:
        for p in crawled_pages:
            if not detected_phone and p.get("phones_found"):
                detected_phone = p["phones_found"][0]
            for ext in p.get("og_tags", {}).values():
                if "http" in ext and any(ext.endswith(img_ext) for img_ext in (".png", ".jpg", ".jpeg", ".webp")):
                    if ext not in detected_images:
                        detected_images.append(ext)

    schema: Dict[str, Any] = {
        "@context": "https://schema.org",
        "@type": schema_type,
        "name": b_name
    }

    if website_url:
        schema["url"] = website_url

    missing_fields = []

    # Address block
    if city or country or address:
        addr_dict: Dict[str, Any] = {
            "@type": "PostalAddress"
        }
        if address:
            addr_dict["streetAddress"] = address
        else:
            missing_fields.append("streetAddress")
            
        if area:
            addr_dict["addressLocality"] = f"{area}, {city}" if city else area
        elif city:
            addr_dict["addressLocality"] = city
        else:
            missing_fields.append("addressLocality")
            
        if country:
            addr_dict["addressCountry"] = country
        else:
            missing_fields.append("addressCountry")
            
        addr_dict["postalCode"] = "[INSERT_POSTAL_CODE]"
        missing_fields.append("postalCode")
        
        schema["address"] = addr_dict
    else:
        missing_fields.extend(["streetAddress", "addressLocality", "addressCountry", "postalCode"])

    # Telephone
    if detected_phone:
        schema["telephone"] = detected_phone
    else:
        missing_fields.append("telephone")

    # Image
    if detected_images:
        schema["image"] = detected_images[0]
    else:
        missing_fields.append("image")

    # Services / Offers
    if offerings:
        schema["makesOffer"] = [
            {"@type": "Offer", "itemOffered": {"@type": "Service", "name": off}}
            for off in offerings[:6]
        ]

    # Social profiles placeholder if unknown
    schema["sameAs"] = [
        "[LINK_TO_GOOGLE_BUSINESS_PROFILE]",
        "[LINK_TO_LINKEDIN_OR_FACEBOOK]"
    ]
    missing_fields.append("sameAs (social profiles)")

    return {
        "schema_json": json.dumps(schema, indent=2),
        "schema_dict": schema,
        "schema_type": schema_type,
        "missing_fields": missing_fields
    }
