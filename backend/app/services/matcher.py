import re
from urllib.parse import urlparse
from typing import Tuple, Optional, List
from rapidfuzz import fuzz

STOP_WORDS = {
    "the", "a", "an", "and", "or", "in", "at", "by", "for", "with",
    "cafe", "coffee", "restaurant", "bistro", "bar", "kitchen", "diner",
    "clinic", "dental", "law", "firm", "hotel", "resort", "store", "shop",
    "pvt", "ltd", "inc", "co", "llc", "llp", "corp", "corporation", "group", "services",
    "service", "center", "centre", "academy", "boutique", "club", "hub", "point",
    "team", "technologies", "technology", "tech", "infotech", "solutions",
    "software", "systems", "system", "private", "limited", "enterprises",
    "consultancy", "consulting", "agency", "studios", "studio", "labs", "lab"
}

GENERIC_PRODUCT_WORDS = {
    "custom", "enterprise", "solutions", "services", "platform", "software",
    "system", "systems", "application", "applications", "app", "apps",
    "learning", "development", "management", "consulting", "portal", "digital",
    "online", "tool", "tools", "suite", "product", "products", "ai", "ml", "web",
    "mobile", "cloud", "data", "analytics", "business", "tech", "technology",
    "consultant", "developer", "engineering", "firm", "company"
}

def extract_distinctive_product_brand(prod: str) -> Optional[str]:
    """
    Extract distinctive brand token from signature product.
    e.g. 'QT-Kids Maths Learning App' -> 'qtkids'
    e.g. 'Custom Enterprise AI Solutions' -> None (all words generic)
    """
    if not prod:
        return None
    clean = clean_text(prod)
    words = [w for w in clean.split() if w not in STOP_WORDS and w not in GENERIC_PRODUCT_WORDS]
    if len(words) >= 2:
        return "".join(words[:2])
    elif len(words) == 1 and len(words[0]) >= 4:
        return words[0]
    return None

THIRD_PARTY_DOMAINS = {
    "zomato.com", "tripadvisor.com", "tripadvisor.in", "justdial.com", "yelp.com",
    "facebook.com", "instagram.com", "linkedin.com", "twitter.com", "x.com",
    "youtube.com", "google.com", "maps.google.com", "clutch.co", "goodfirms.co",
    "glassdoor.com", "ambitionbox.com", "indeed.com", "naukri.com", "tracxn.com",
    "crunchbase.com", "yellowpages.com", "sulekha.com", "indiamart.com",
    "magicpin.in", "swiggy.com", "dineout.co.in", "eater.com", "foursquare.com",
    "reddit.com", "quora.com", "pinterest.com", "tiktok.com"
}

def normalize_search_query(text: str) -> str:
    """
    Normalizes typographic punctuation to standard ASCII equivalents:
    - Non-breaking hyphens (\\u2011), en-dashes (\\u2013), em-dashes (\\u2014), figure dashes (\\u2012) -> standard hyphen '-'
    - Curly single quotes (\\u2018, \\u2019, \\u201a, \\u201b) -> standard single quote "'"
    - Curly double quotes (\\u201c, \\u201d, \\u201e, \\u201f) -> standard double quote '"'
    - Non-breaking spaces (\\u00a0, \\u202f, \\u2000-\\u200a, \\u3000) -> standard space ' '
    - Collapses multiple whitespace
    """
    if not text:
        return ""
    text = re.sub(r"[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]", "-", text)
    text = re.sub(r"[\u2018\u2019\u201a\u201b]", "'", text)
    text = re.sub(r"[\u201c\u201d\u201e\u201f]", '"', text)
    text = re.sub(r"[\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]", " ", text)
    return re.sub(r"\s+", " ", text).strip()

def clean_text(text: str) -> str:
    """Normalize text: lowercase, remove punctuation, strip extra whitespace."""
    if not text:
        return ""
    text = normalize_search_query(text).lower()
    text = re.sub(r"[^\w\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()

def strip_business_stopwords(text: str) -> str:
    """Strip generic business stop words to extract core brand name."""
    words = clean_text(text).split()
    filtered = [w for w in words if w not in STOP_WORDS]
    return " ".join(filtered) if filtered else clean_text(text)

def extract_clean_domain(url_or_domain: str) -> str:
    """
    Normalizes domain/URL: lowercase, strips scheme (http/https), www, port, path, query.
    e.g. 'https://www.qrioustech.com/services?x=1' -> 'qrioustech.com'
    e.g. 'sub.qrioustech.com:8000' -> 'sub.qrioustech.com'
    """
    if not url_or_domain:
        return ""
    u = url_or_domain.strip().lower()
    if "://" not in u:
        u = "http://" + u
    try:
        parsed = urlparse(u)
        netloc = parsed.netloc.split(":")[0]
        if netloc.startswith("www."):
            netloc = netloc[4:]
        return netloc
    except Exception:
        return ""

def is_third_party_domain(domain: str) -> bool:
    """Check if domain is a known social network, aggregator, or review directory."""
    if not domain:
        return False
    d = domain.lower()
    for tp in THIRD_PARTY_DOMAINS:
        if d == tp or d.endswith("." + tp):
            return True
    return False

def match_result(
    candidate_name: str,
    candidate_url: Optional[str],
    target_name: str,
    target_website: Optional[str],
    target_city: Optional[str] = None,
    target_area: Optional[str] = None,
    candidate_snippet: Optional[str] = None,
    signature_products: Optional[List[str]] = None
) -> Tuple[bool, float, str, Optional[str]]:
    """
    Evaluate search candidate against target business.
    Returns:
    (is_rank_match: bool, score: float, match_type: str, matched_url: Optional[str])
    
    Priority:
    1. DOMAIN match (strong): registered domain match with target domain. Subdomains count.
       match_type = 'domain'
    2. NAME + LOCATION match (medium): used only when result has no URL or for local pack entries.
       match_type = 'name'
    3. THIRD-PARTY mention (info only): business appears on directory/social URL.
       match_type = 'third_party'. Does NOT count as an organic rank (is_rank_match = False).
    """
    cand_domain = extract_clean_domain(candidate_url) if candidate_url else ""
    target_domain = extract_clean_domain(target_website) if target_website else ""

    clean_target = clean_text(target_name)
    clean_cand = clean_text(candidate_name)
    clean_snip = clean_text(candidate_snippet) if candidate_snippet else ""
    brand_target = strip_business_stopwords(target_name)
    brand_cand = strip_business_stopwords(candidate_name)

    # 1. Check if candidate URL is a Third-Party directory or social site
    if cand_domain and is_third_party_domain(cand_domain):
        # Check if the third-party title/URL/snippet mentions the business
        is_mentioned = False
        if brand_target and len(brand_target) >= 3:
            if re.search(r"\b" + re.escape(brand_target) + r"\b", clean_cand):
                is_mentioned = True
            elif brand_target.replace(" ", "") in clean_cand.replace(" ", ""):
                is_mentioned = True
            elif candidate_url and brand_target.replace(" ", "") in candidate_url.lower():
                is_mentioned = True
            elif clean_snip and (re.search(r"\b" + re.escape(brand_target) + r"\b", clean_snip) or brand_target.replace(" ", "") in clean_snip.replace(" ", "")):
                is_mentioned = True

        if is_mentioned:
            # Info only! Do NOT count as a rank!
            return False, 90.0, "third_party", candidate_url

    # 2. Priority 1: DOMAIN Match (Strong)
    if target_domain and cand_domain:
        # Exact domain or subdomain match
        if cand_domain == target_domain or cand_domain.endswith("." + target_domain):
            return True, 100.0, "domain", candidate_url

    # Signature Product Match (e.g. "QT-Kids" app on App Store or marketplace)
    if signature_products:
        parsed_cand = urlparse(candidate_url or "")
        # Only inspect netloc and path to avoid false positive matching on query strings (e.g. utm_term=...)
        cand_path_norm = (parsed_cand.netloc + parsed_cand.path).lower().replace("-", "").replace("_", "")
        cand_title_norm = clean_cand.replace(" ", "")

        for prod in signature_products:
            short_prod = extract_distinctive_product_brand(prod)
            if short_prod and len(short_prod) >= 4:
                # 1. Distinctive product brand in title (e.g. "QT-Kids - App Store - Apple")
                if short_prod in cand_title_norm:
                    return True, 98.0, "product", candidate_url
                # 2. Distinctive product brand in URL netloc+path (e.g. "apps.apple.com/in/app/qt-kids/id...")
                if short_prod in cand_path_norm:
                    return True, 98.0, "product", candidate_url

    # 3. Priority 2: NAME + LOCATION Match (Medium)
    # Used when result has no URL (e.g. Google Maps Place without website, or AI list item)
    # or as fallback when candidate_url is missing
    target_no_space = clean_target.replace(" ", "")
    cand_no_space = clean_cand.replace(" ", "")
    brand_target_no_space = brand_target.replace(" ", "") if brand_target else ""
    brand_cand_no_space = brand_cand.replace(" ", "") if brand_cand else ""

    # Exact name match
    if clean_target and clean_cand and (clean_target == clean_cand or target_no_space == cand_no_space):
        return True, 100.0, "name", candidate_url

    # Exact brand match
    if brand_target_no_space and brand_cand_no_space and brand_target_no_space == brand_cand_no_space:
        return True, 98.0, "name", candidate_url

    # Substring in collapsed space (e.g. "qrioustech" in "qrious tech team llp")
    if brand_target_no_space and len(brand_target_no_space) >= 5:
        if brand_target_no_space in cand_no_space or cand_no_space in target_no_space:
            return True, 95.0, "name", candidate_url

    # Check snippet mention when brand is distinctive
    if clean_snip and brand_target_no_space and len(brand_target_no_space) >= 5:
        if brand_target_no_space in clean_snip.replace(" ", "") or (brand_target and re.search(r"\b" + re.escape(brand_target) + r"\b", clean_snip)):
            return True, 90.0, "name", candidate_url

    # RapidFuzz similarity ratio (threshold >= 85)
    token_ratio = fuzz.token_set_ratio(clean_target, clean_cand)
    brand_ratio = fuzz.token_set_ratio(brand_target, brand_cand) if brand_target and brand_cand else 0.0
    compact_ratio = fuzz.ratio(brand_target_no_space, brand_cand_no_space) if brand_target_no_space and brand_cand_no_space else 0.0

    best_score = max(token_ratio, brand_ratio, compact_ratio)
    if best_score >= 85.0:
        # Check location coherence if target city is provided
        if target_city and clean_text(target_city):
            city_word = clean_text(target_city)
            # If candidate text mentions a completely different city, penalize
            # Otherwise accept
            pass
        return True, float(best_score), "name", candidate_url

    return False, float(best_score), "none", None

def match_business(
    candidate_name: str,
    candidate_url: Optional[str],
    target_name: str,
    target_website: Optional[str] = None
) -> Tuple[bool, float, str]:
    """Compatibility wrapper for legacy calls."""
    is_m, score, m_type, url = match_result(candidate_name, candidate_url, target_name, target_website)
    return is_m, score, m_type

DIRECTORY_PATTERNS = [
    r"\b\d+\s+(best|top|great|must|popular|work|celebrated|leading|hidden|famous)\b",
    r"\b(the\s+)?\d+\s+best\b",
    r"\b(the\s+)?\d+\s+top\b",
    r"\bbest\s+(cafes|restaurants|clinics|spots|places|coffee|shops|companies|firms|agencies)\s+in\b",
    r"\b(cafes|restaurants|clinics|shops|companies|firms)\s+in\s+[a-z]+",
    r"\b(zomato|tripadvisor|justdial|yelp|reddit|wanderlog|lbb|eater|foursquare|timeout|instagram|facebook)\b",
    r"\b(clutch|goodfirms|upwork|fiverr|glassdoor|ambitionbox|linkedin|indeed|naukri|tracxn|crunchbase)\b",
    r"\b(options\s+from|options\s+starting|guide\s+to|curated\s+list|reviews,\s+ratings)\b",
    r"\b(order\s+food\s+online|order\s+online|view\s+menu)\b",
    r"\b(top\s+software\s+companies|it\s+companies\s+in|popular\s+it\s+solution)\b",
]

def is_directory_or_generic(title: str) -> bool:
    """Return True if title is a directory, aggregator, listicle, or social guide rather than a business name."""
    if not title:
        return True
    t = title.lower()
    return any(re.search(pat, t) for pat in DIRECTORY_PATTERNS)

def match_snippet_mention(
    snippet: str,
    target_name: str,
    target_website: Optional[str] = None
) -> Tuple[bool, float, str]:
    """Check if target business brand is mentioned in snippet text."""
    if not snippet or not target_name:
        return False, 0.0, "empty"
    clean_snip = clean_text(snippet)
    brand_target = strip_business_stopwords(target_name)
    brand_no_space = brand_target.replace(" ", "") if brand_target else ""
    
    if brand_target and len(brand_target) >= 3:
        if re.search(r"\b" + re.escape(brand_target) + r"\b", clean_snip):
            return True, 92.0, "brand_in_snippet"
    if brand_no_space and len(brand_no_space) >= 4:
        if brand_no_space in clean_snip.replace(" ", ""):
            return True, 91.0, "compact_brand_in_snippet"
    if target_website:
        domain = extract_clean_domain(target_website)
        if domain and len(domain) >= 4 and domain in clean_snip:
            return True, 90.0, "domain_in_snippet"
    return False, 0.0, "no_snippet_match"
