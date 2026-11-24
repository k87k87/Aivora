import re
from urllib.parse import urlparse
from typing import Tuple, Optional
from rapidfuzz import fuzz

STOP_WORDS = {
    "the", "a", "an", "and", "or", "in", "at", "by", "for", "with",
    "cafe", "coffee", "restaurant", "bistro", "bar", "kitchen", "diner",
    "clinic", "dental", "law", "firm", "hotel", "resort", "store", "shop",
    "pvt", "ltd", "inc", "co", "llc", "corp", "corporation", "group", "services",
    "center", "centre", "academy", "boutique", "club", "hub", "point"
}

def clean_text(text: str) -> str:
    """Normalize text: lowercase, remove punctuation, strip extra whitespace."""
    if not text:
        return ""
    text = text.lower()
    # Replace punctuation and special chars with space
    text = re.sub(r"[^\w\s]", " ", text)
    # Collapse multiple spaces
    return re.sub(r"\s+", " ", text).strip()

def strip_business_stopwords(text: str) -> str:
    """Strip generic business stop words to extract core brand name."""
    words = clean_text(text).split()
    filtered = [w for w in words if w not in STOP_WORDS]
    return " ".join(filtered) if filtered else clean_text(text)

def extract_domain(url: str) -> str:
    """Extract clean domain name without www, subdomains, or TLD (e.g. https://www.bournvitacafe.in -> bournvitacafe)."""
    if not url:
        return ""
    try:
        if not url.startswith("http://") and not url.startswith("https://"):
            url = "http://" + url
        parsed = urlparse(url)
        netloc = parsed.netloc.lower()
        # Remove port if any
        netloc = netloc.split(":")[0]
        # Remove www
        if netloc.startswith("www."):
            netloc = netloc[4:]
        # Get core domain (first token before TLD)
        parts = netloc.split(".")
        if len(parts) >= 2:
            return parts[0]
        return netloc
    except Exception:
        return ""

def match_business(
    candidate_name: str,
    candidate_url: Optional[str],
    target_name: str,
    target_website: Optional[str] = None
) -> Tuple[bool, float, str]:
    """
    Match candidate against target business name and optional website.
    Returns: (is_match: bool, score: float, match_reason: str)
    """
    if not candidate_name:
        return False, 0.0, "empty_candidate"

    clean_target = clean_text(target_name)
    clean_candidate = clean_text(candidate_name)
    
    brand_target = strip_business_stopwords(target_name)
    brand_candidate = strip_business_stopwords(candidate_name)

    # 1. Exact match on normalized or stripped brand
    if clean_target == clean_candidate:
        return True, 100.0, "exact_match"
    if brand_target and brand_candidate and brand_target == brand_candidate:
        return True, 98.0, "exact_brand_match"

    # 2. Substring containment
    if brand_target and len(brand_target) >= 4:
        # Check whole word containment in candidate
        pattern = r"\b" + re.escape(brand_target) + r"\b"
        if re.search(pattern, clean_candidate):
            return True, 95.0, "target_in_candidate_words"
        # Check candidate in target
        if brand_candidate and len(brand_candidate) >= 4:
            cand_pattern = r"\b" + re.escape(brand_candidate) + r"\b"
            if re.search(cand_pattern, clean_target):
                return True, 92.0, "candidate_in_target_words"

    # 3. Rapidfuzz similarity ratio (threshold >= 85)
    # Token set ratio handles word reorderings and extra tokens
    token_ratio = fuzz.token_set_ratio(clean_target, clean_candidate)
    brand_token_ratio = fuzz.token_set_ratio(brand_target, brand_candidate) if brand_target and brand_candidate else 0.0
    partial_ratio = fuzz.partial_ratio(brand_target, brand_candidate) if brand_target and brand_candidate else 0.0
    
    max_fuzz = max(token_ratio, brand_token_ratio, partial_ratio)
    if max_fuzz >= 85.0:
        return True, float(max_fuzz), f"fuzzy_ratio_{max_fuzz:.1f}"

    # 4. Website domain match
    if target_website and candidate_url:
        target_domain = extract_domain(target_website)
        candidate_domain = extract_domain(candidate_url)
        if target_domain and candidate_domain and len(target_domain) >= 3:
            if target_domain == candidate_domain:
                return True, 99.0, "domain_exact_match"
            if target_domain in candidate_domain or candidate_domain in target_domain:
                return True, 90.0, "domain_sub_match"

    # Also check if target brand matches candidate domain
    if brand_target and candidate_url:
        cand_domain = extract_domain(candidate_url)
        brand_no_space = brand_target.replace(" ", "")
        if cand_domain and len(brand_no_space) >= 4 and brand_no_space in cand_domain:
            return True, 88.0, "brand_in_domain_match"

    return False, float(max_fuzz), "no_match"


DIRECTORY_PATTERNS = [
    r"\b\d+\s+(best|top|great|must|popular|work|celebrated|leading|hidden|famous)\b",
    r"\b(the\s+)?\d+\s+best\b",
    r"\b(the\s+)?\d+\s+top\b",
    r"\bbest\s+(cafes|restaurants|clinics|spots|places|coffee|shops)\s+in\b",
    r"\b(cafes|restaurants|clinics|shops)\s+in\s+[a-z]+",
    r"\b(zomato|tripadvisor|justdial|yelp|reddit|wanderlog|lbb|eater|foursquare|timeout|instagram|facebook)\b",
    r"\b(options\s+from|options\s+starting|guide\s+to|curated\s+list|reviews,\s+ratings)\b",
    r"\b(order\s+food\s+online|order\s+online|view\s+menu)\b",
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
    """
    Check if target business brand is mentioned in search snippet text (e.g. within a listicle or directory).
    """
    if not snippet or not target_name:
        return False, 0.0, "empty"
    
    clean_snip = clean_text(snippet)
    brand_target = strip_business_stopwords(target_name)
    
    # 1. Whole word brand match
    if brand_target and len(brand_target) >= 3:
        pattern = r"\b" + re.escape(brand_target) + r"\b"
        if re.search(pattern, clean_snip):
            return True, 92.0, "brand_in_snippet"
            
    # 2. Website domain match in snippet
    if target_website:
        domain = extract_domain(target_website)
        if domain and len(domain) >= 4 and domain in clean_snip:
            return True, 90.0, "domain_in_snippet"
            
    return False, 0.0, "no_snippet_match"

