import re
import json
import logging
from typing import List, Dict, Any, Optional
from app.services.gemini import generate_content_safe, clean_json_payload

logger = logging.getLogger(__name__)

STOP_LOCATION_WORDS = {
    "near", "in", "around", "at", "best", "top", "good", "rated",
    "services", "companies", "company", "firm", "firms", "service",
    "within", "km", "miles", "downtown", "center", "city"
}

def extract_core_topic_deterministic(prompt: str, city: str = "", area: str = "") -> str:
    """Fallback keyword cleaner if Gemini is offline."""
    clean = prompt.lower()
    if city:
        clean = clean.replace(city.lower(), "")
    if area:
        clean = clean.replace(area.lower(), "")
    words = re.findall(r"\b[a-z]{3,}\b", clean)
    filtered = [w for w in words if w not in STOP_LOCATION_WORDS]
    return " ".join(filtered) if filtered else prompt

async def extract_topics_with_gemini(prompts: List[str], profile: Any) -> Dict[str, str]:
    """Extract core semantic topic phrases from customer search queries using Gemini."""
    prompt_list = prompts[:50]
    system_instruction = (
        "You are an SEO entity and intent extractor. For each user search query, extract the core commercial topic phrase "
        "by stripping location qualifiers (like 'in Ahmedabad', 'near me') and query boilerplates (like 'top 10', 'where to find'). "
        "Return a JSON object mapping each exact input query string to its concise core topic phrase."
    )
    user_payload = {
        "queries": prompt_list,
        "business_type": getattr(profile, "business_type", "Business") if hasattr(profile, "business_type") else (profile.get("business_type", "") if isinstance(profile, dict) else "")
    }

    try:
        raw_resp = await generate_content_safe(
            contents=[json.dumps(user_payload)],
            system_instruction=system_instruction,
            json_mode=True
        )
        if raw_resp:
            cleaned = clean_json_payload(raw_resp)
            data = json.loads(cleaned)
            if isinstance(data, dict):
                return {k: str(v) for k, v in data.items()}
    except Exception as e:
        logger.warning(f"Gemini topic extraction error (falling back to deterministic): {e}")

    loc = getattr(profile, "location", None)
    city = getattr(loc, "city", "") if loc else (profile.get("location", {}).get("city", "") if isinstance(profile, dict) else "")
    area = getattr(loc, "area", "") if loc else (profile.get("location", {}).get("area", "") if isinstance(profile, dict) else "")
    return {p: extract_core_topic_deterministic(p, city, area) for p in prompts}

def generate_dynamic_content_strategy(
    topic: str,
    prompt: str,
    category: str = "generic",
    city: str = "",
    coverage: str = "missing",
    best_page: Optional[str] = None,
    competitors: Optional[List[str]] = None,
    highest_score: int = 0
) -> Dict[str, str]:
    """Generates an intent-specific, non-generic heading, multi-bullet outline, and crawl evidence."""
    t_lower = topic.lower() + " " + prompt.lower()
    comps = competitors or []
    comp_str = f" (e.g. {', '.join(comps[:2])})" if comps else ""
    city_suffix = f" in {city}" if (city and ("near" in prompt.lower() or "in " in prompt.lower() or category == "location")) else ""

    # 1. Dynamic Crawl Evidence
    if coverage == "covered":
        evidence = f"Your site comprehensively covers '{topic}'. Prominently featured in title or headings with strong ranking signals."
    elif coverage == "weak":
        page_ref = f" on {best_page}" if best_page else " across secondary pages"
        evidence = (
            f"Topic '{topic}' has minor keyword presence{page_ref}, but lacks an H1/H2 header, dedicated landing section, or structured schema. "
            f"Search engines and AI models treat this as incidental mention rather than a primary business capability, allowing competitors{comp_str} to outrank you."
        )
    else:
        evidence = (
            f"Topic '{topic}' is completely absent from all crawled pages on your site. "
            f"Search bots find zero topical authority or service specifications on your site for this query, diverting high-intent traffic to outranking competitors{comp_str}."
        )

    # 2. Domain-Specific Heading & Multi-Bullet Outline
    if any(k in t_lower for k in ["edtech", "education", "kids", "learning", "school", "student", "math"]):
        heading = f"Cross-Platform EdTech & Educational Mobile App Development{city_suffix}"
        outline = (
            "• Interactive Learning Modules: Build gamified quizzes, video micro-lessons, student progress dashboards, and live classroom integrations.\n"
            "• COPPA & Privacy Compliance: Implement strict student data protection, parental consent workflows, and age-appropriate UI/UX guidelines.\n"
            "• Cross-Platform Performance: Deploy offline sync, responsive touchscreen interactivity with Flutter/React Native, and low-latency asset caching.\n"
            "• Social Proof & Conversion: Highlight student retention metrics, EdTech client case studies, and transparent development milestone pricing."
        )
    elif any(k in t_lower for k in ["fintech", "banking", "payment", "finance", "crypto", "trading", "wallet"]):
        heading = f"High-Velocity FinTech Engineering & Rapid MVP Prototyping{city_suffix}"
        outline = (
            "• High-Security FinTech Architecture: Implement PCI-DSS compliance, biometric multi-factor authentication, and end-to-end cryptographic encryption.\n"
            "• Rapid 2-to-4 Week MVP Delivery: Fast-track MVP sprints with modular microservices designed specifically for venture-backed FinTech startups.\n"
            "• Seamless Financial Gateways: Low-latency integrations with Stripe, Plaid, Open Banking APIs, and real-time transaction reconciliation pipelines.\n"
            "• Proof of Reliability: Feature high-throughput transaction benchmarks (10k+ TPS), security audit certifications, and startup case studies."
        )
    elif any(k in t_lower for k in ["hipaa", "healthcare", "hospital", "patient", "medical", "clinic", "ehr", "telehealth"]):
        heading = f"HIPAA-Compliant Healthcare Software & Clinical AI Pipelines{city_suffix}"
        outline = (
            "• Regulatory & Data Compliance: Complete HIPAA, HITECH, and HL7/FHIR compliant architectures with signed Business Associate Agreements (BAAs).\n"
            "• Core Clinical Systems: Secure telehealth video consultations, EHR/EMR data exchange, electronic prescriptions, and automated patient intake.\n"
            "• PHI Security Protocols: Role-based access control (RBAC), TLS 1.3 encryption in transit, AES-256 at rest, and immutable audit logging.\n"
            "• Enterprise Trust: Showcase clinical safety evaluations, hospital deployment testimonials, and compliance whitepapers."
        )
    elif any(k in t_lower for k in ["llm", "large language model", "generative ai", "ai pipeline", "rag", "ai model", "chatbot"]):
        heading = f"Enterprise AI Pipelines & Custom LLM Integration Solutions{city_suffix}"
        outline = (
            "• Custom AI Model Architecture: Retrieval-Augmented Generation (RAG) pipelines, enterprise vector embeddings, and specialized fine-tuning.\n"
            "• Secure Private Cloud Deployment: Deploy on VPC or dedicated AWS Bedrock/GCP Vertex AI with zero data-leakage guarantees for proprietary IP.\n"
            "• Performance & Guardrails: Strict hallucination guardrails, response evaluation frameworks, and cost-per-token optimization algorithms.\n"
            "• Demonstrable ROI: Publish latency/accuracy benchmarks, interactive demo sandboxes, and enterprise productivity case studies."
        )
    elif any(k in t_lower for k in ["visualization", "bi ", "dashboard", "analytics", "reporting", "data warehouse"]):
        heading = f"Enterprise BI & Real-Time Data Visualization Dashboards{city_suffix}"
        outline = (
            "• Executive & Operational Dashboards: High-performance KPI monitoring, multi-tenant drill-downs, and sub-second query latency.\n"
            "• Unified Data Pipeline: Seamless connectors to Snowflake, BigQuery, AWS Redshift, and PostgreSQL with automated real-time ETL refreshes.\n"
            "• Embedded Analytics & Export: White-labeled dashboards with granular role-based permissions, automated PDF/CSV reports, and Slack/Teams alerts.\n"
            "• Client Proof: Feature data scalability case studies (100M+ rows), interactive live UI previews, and user adoption metrics."
        )
    elif any(k in t_lower for k in ["ui/ux", "design system", "design studio", "user experience", "wireframe"]):
        heading = f"Enterprise UI/UX Design Systems & High-Conversion Product Design{city_suffix}"
        outline = (
            "• Scalable Design System: Atomic component libraries, Figma design tokens, and comprehensive developer documentation.\n"
            "• User-Centric B2B Research: Complex workflow mapping, user journey heuristics, click-path analysis, and WCAG 2.1 AA accessibility compliance.\n"
            "• Interactive Prototypes & Handoff: Clickable high-fidelity Figma prototypes, micro-interaction specs, and rapid engineering design handoff.\n"
            "• Track Record: Present before/after conversion rate case studies, user task completion metrics, and interactive visual design portfolios."
        )
    elif any(k in t_lower for k in ["cloud", "aws", "azure", "google cloud", "devops", "kubernetes", "microservice", "full-stack", "full stack"]):
        heading = f"Full-Stack Cloud Engineering & Scalable Web Application Development{city_suffix}"
        outline = (
            "• Modern Cloud Native Stack: Resilient microservices, Next.js/React frontend architecture, serverless APIs, and distributed database sharding.\n"
            "• Enterprise Reliability & SLAs: Automated multi-region failover, 99.99% uptime SLAs, CI/CD pipeline automation, and auto-scaling pods.\n"
            "• Legacy Modernization: Systematic refactoring of legacy monoliths into maintainable cloud containers with zero operational downtime.\n"
            "• Trust Assets: Architecture blueprints, SOC 2 compliance readiness, and cloud cost-optimization benchmark case studies."
        )
    elif any(k in t_lower for k in ["tea", "chai", "snack", "cafe", "coffee", "bistro", "restaurant", "food", "menu"]):
        heading = f"Authentic Specialty Beverages, Snacks & Café Experience{city_suffix}"
        outline = (
            "• Signature Menu & Ingredients: Showcase handcrafted blends, premium authentic ingredients, customizable flavors, and allergen-free snack choices.\n"
            "• Ambiance & Work-Friendly Space: Detail high-speed Wi-Fi availability, abundant laptop charging sockets, comfortable seating, and cozy music vibes.\n"
            "• Seamless Ordering & Delivery: Direct online order pickup, doorstep delivery options, and interactive Google Maps directions for walk-ins.\n"
            "• Community & Reviews: Highlight customer testimonials, Instagram photo check-ins, local food critic ratings, and loyalty rewards."
        )
    else:
        formatted_t = topic.strip().title()
        heading = f"Dedicated {formatted_t} Services & Engineering{city_suffix}"
        outline = (
            f"• Core Service Offerings: Clearly itemize specific technical capabilities, delivery frameworks, and custom solutions for {topic}.\n"
            f"• Proven Delivery Process: Step-by-step engagement model covering discovery, agile sprint development, QA testing, and continuous support.\n"
            f"• Commercial Transparency: Transparent project timelines, dedicated team structure, pricing tiers, and localized service-level agreements.\n"
            f"• Validation & Case Studies: Concrete client outcomes, ROI metrics, client video testimonials, and downloadable technical specifications."
        )

    return {
        "proposed_heading": heading,
        "proposed_outline": outline,
        "evidence": evidence
    }

async def analyze_content_gaps(
    missed_prompts: List[Dict[str, Any]],
    crawled_pages: List[Dict[str, Any]],
    profile: Any,
    run_results: Optional[List[Dict[str, Any]]] = None
) -> List[Dict[str, Any]]:
    """
    Evaluates where the website lacks content coverage for customer queries
    where the business failed to rank (missed or rank > 10).
    """
    if not missed_prompts or not crawled_pages:
        return []

    prompt_texts = [p.get("prompt", "") for p in missed_prompts if p.get("prompt")]
    if not prompt_texts:
        return []

    topics_map = await extract_topics_with_gemini(prompt_texts, profile)
    gaps: List[Dict[str, Any]] = []

    seen_prompts = set()
    unique_missed_prompts = []
    for item in missed_prompts:
        p_text = item.get("prompt", "").strip()
        if p_text and p_text not in seen_prompts:
            seen_prompts.add(p_text)
            unique_missed_prompts.append(item)

    for item in unique_missed_prompts:
        p_text = item.get("prompt", "")
        topic = topics_map.get(p_text) or extract_core_topic_deterministic(p_text)
        topic_lower = topic.lower().strip()
        topic_tokens = set(re.findall(r"\b[a-z]{3,}\b", topic_lower))

        coverage = "missing"
        best_page = None
        highest_score = 0

        for p in crawled_pages:
            url = p.get("url", "")
            title = p.get("title", "").lower()
            h1s = " ".join(p.get("h1", [])).lower()
            h2s = " ".join(p.get("h2", [])).lower()
            body = p.get("visible_text", "").lower()

            if topic_lower in title or topic_lower in h1s or (topic_tokens and topic_tokens.issubset(set(re.findall(r"\b[a-z]{3,}\b", title + " " + h1s)))):
                coverage = "covered"
                best_page = url
                break
            
            score = 0
            if topic_lower in h2s:
                score += 5
            if topic_lower in body:
                score += 3
            if topic_tokens:
                overlap = len(topic_tokens.intersection(set(re.findall(r"\b[a-z]{3,}\b", body))))
                score += overlap

            if score > highest_score:
                highest_score = score
                best_page = url

        if coverage != "covered":
            if highest_score >= 3:
                coverage = "weak"
            else:
                coverage = "missing"

        competitors_for_prompt = []
        third_party_url = None
        if run_results:
            for rr in run_results:
                if rr.get("prompt") == p_text:
                    if rr.get("competitors"):
                        competitors_for_prompt.extend(rr["competitors"][:3])
                    if rr.get("match_type") == "third_party":
                        third_party_url = rr.get("matched_url")

        geo = ""
        if hasattr(profile, "location") and getattr(profile.location, "city", None):
            geo = getattr(profile.location, "city")
        elif isinstance(profile, dict) and profile.get("location", {}).get("city"):
            geo = profile["location"]["city"]

        cat = item.get("category", "generic")
        strat = generate_dynamic_content_strategy(
            topic=topic,
            prompt=p_text,
            category=cat,
            city=geo,
            coverage=coverage,
            best_page=best_page,
            competitors=competitors_for_prompt,
            highest_score=highest_score
        )

        outline_text = strat["proposed_outline"]
        if third_party_url:
            outline_text += f"\nNote: You currently rank via third-party directory ({third_party_url}) rather than your own site."

        gaps.append({
            "prompt": p_text,
            "topic": topic,
            "coverage": coverage,
            "best_page": best_page,
            "evidence": strat["evidence"],
            "suggestion": {
                "proposed_heading": strat["proposed_heading"],
                "proposed_outline": outline_text,
                "outranking_competitors": list(set(competitors_for_prompt))[:3]
            }
        })

    return gaps
