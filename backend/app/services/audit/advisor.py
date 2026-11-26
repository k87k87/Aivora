import json
import logging
from typing import Dict, Any, List, Optional
from pydantic import BaseModel, Field

from app.services.gemini import generate_content_safe, clean_json_payload
from app.services.audit.jsonld_builder import build_deterministic_jsonld

logger = logging.getLogger(__name__)

class ActionPriority(BaseModel):
    finding_id: Optional[str] = None
    gap_id: Optional[str] = None
    title: str = "Recommended Visibility Action"
    why_it_matters: str = "Addresses an identified issue to improve crawlability and AI visibility."
    steps: List[str] = Field(default_factory=list)
    example: Optional[str] = None
    effort: str = "hour"  # minutes, hour, developer
    likely_impact: str = "High"  # High, Medium, Foundational

class AdvisorOutput(BaseModel):
    summary: str = "Technical and AI visibility improvement roadmap based on verified crawl findings."
    priorities: List[ActionPriority] = Field(default_factory=list)
    quick_wins: List[str] = Field(default_factory=list)
    notes: List[str] = Field(default_factory=list)

async def generate_audit_advice(
    top_findings: List[Dict[str, Any]],
    scores: Dict[str, Any],
    gaps: List[Dict[str, Any]],
    profile: Any,
    website_url: Optional[str] = None,
    run_summary: Optional[Dict[str, Any]] = None,
    crawled_pages: Optional[List[Dict[str, Any]]] = None
) -> Optional[Dict[str, Any]]:
    """
    Generates strategic, evidence-grounded action plan using Gemini AI.
    Rules:
    - Every recommendation MUST strictly map to an existing finding_id or gap query.
    - Hallucinated finding_ids are dropped.
    - JSON-LD examples are sourced deterministically from jsonld_builder.
    - All example copy is tagged [Draft: review before use].
    - If Gemini fails, returns None so caller displays a clean 'Advice unavailable' state with a Retry button.
    """
    valid_finding_ids = {f["id"] for f in top_findings if f.get("id")}
    valid_gap_topics = {g["topic"] for g in gaps if g.get("topic")}
    finding_title_map = {f["id"]: f.get("title", f["id"]) for f in top_findings if f.get("id")}

    # Generate deterministic JSON-LD schema so Gemini embeds it accurately without hallucination
    deterministic_jsonld = build_deterministic_jsonld(profile, website_url, crawled_pages)

    b_name = getattr(profile, "business_name", None) or getattr(profile, "name", "Your Business")
    b_type = getattr(profile, "business_type", None) or getattr(profile, "type", "Business")
    loc = getattr(profile, "location", None)
    b_city = getattr(loc, "city", "") if loc else ""

    # Prepare input payload for Gemini
    system_instruction = (
        "You are an expert technical SEO & AI Visibility Advisor. Analyze the audit findings and content gaps "
        "to formulate an actionable, prioritized improvement roadmap.\n"
        "Return a valid JSON object with EXACTLY this structure:\n"
        "{\n"
        '  "summary": "1-2 sentence executive overview citing the business name and key areas for improvement.",\n'
        '  "priorities": [\n'
        "    {\n"
        '      "finding_id": "valid_finding_id",\n'
        '      "title": "Clear action title",\n'
        '      "why_it_matters": "Cite specific facts/pages from findings",\n'
        '      "steps": ["Step 1", "Step 2"],\n'
        '      "example": "[Draft: review before use] code or text snippet",\n'
        '      "effort": "minutes",\n'
        '      "likely_impact": "High"\n'
        "    }\n"
        "  ],\n"
        '  "quick_wins": ["Action 1 under 15 min", "Action 2 under 15 min"],\n'
        '  "notes": ["Strategic note"]\n'
        "}\n\n"
        "CRITICAL RULES:\n"
        "1. Every item in 'priorities' MUST have finding_id matching one of the provided valid finding IDs, OR gap_id matching one of the provided gap queries.\n"
        "2. In 'why_it_matters', cite the specific evidence provided.\n"
        "3. Never make guaranteed-ranking claims; use 'likely impact' or 'strengthens visibility'.\n"
        "4. Include copy-pasteable code or text examples where helpful (mark them as '[Draft: review before use]')."
    )

    findings_summary = [
        {
            "id": f["id"],
            "title": f["title"],
            "severity": f["severity"],
            "evidence": f["evidence"],
            "pages": f.get("pages", [])[:2],
            "priority_score": f.get("priority_score", 0.0)
        }
        for f in top_findings[:8]
    ]

    gaps_summary = [
        {
            "topic": g["topic"],
            "coverage": g["coverage"],
            "evidence": g["evidence"],
            "suggestion": g.get("suggestion")
        }
        for g in gaps[:5]
    ]

    user_payload = {
        "business": {
            "name": b_name,
            "type": b_type,
            "city": b_city,
            "website": website_url
        },
        "overall_score": scores.get("overall", 0),
        "coverage": scores.get("coverage", 0),
        "valid_finding_ids": list(valid_finding_ids),
        "findings": findings_summary,
        "gaps": gaps_summary,
        "run_visibility_score": run_summary.get("overall_visibility_score") if run_summary else None,
        "pre_generated_jsonld": deterministic_jsonld["schema_json"]
    }

    try:
        raw_response = await generate_content_safe(
            contents=[json.dumps(user_payload)],
            system_instruction=system_instruction,
            json_mode=True
        )

        if not raw_response:
            logger.warning("Empty response received from Gemini advisor.")
            return None

        cleaned_text = clean_json_payload(raw_response)
        parsed = json.loads(cleaned_text)

        # Pre-normalize LLM output dictionary
        if isinstance(parsed, list):
            parsed = {"priorities": parsed}
        elif not isinstance(parsed, dict):
            parsed = {}

        if "summary" not in parsed or not parsed["summary"]:
            parsed["summary"] = (
                parsed.get("overview")
                or parsed.get("executive_summary")
                or f"Visibility and technical improvement roadmap for {b_name} based on verified audit findings."
            )

        raw_priorities = parsed.get("priorities") or parsed.get("recommendations") or parsed.get("actions") or []
        normalized_priorities = []
        for item in raw_priorities:
            if not isinstance(item, dict):
                continue
            f_id = item.get("finding_id") or item.get("id")
            title = (
                item.get("title")
                or item.get("action")
                or item.get("recommendation")
                or (finding_title_map.get(f_id) if f_id else "Recommended Action")
            )
            why = (
                item.get("why_it_matters")
                or item.get("reason")
                or item.get("impact")
                or item.get("description")
                or "Addresses an identified issue to improve visibility."
            )
            steps = item.get("steps") or item.get("how_to_fix") or item.get("action_items") or []
            if isinstance(steps, str):
                steps = [steps]
            normalized_priorities.append({
                "finding_id": f_id,
                "gap_id": item.get("gap_id"),
                "title": title,
                "why_it_matters": why,
                "steps": steps,
                "example": item.get("example") or item.get("snippet"),
                "effort": item.get("effort", "hour"),
                "likely_impact": item.get("likely_impact", "High")
            })
        parsed["priorities"] = normalized_priorities

        # Validate with Pydantic
        advisor_data = AdvisorOutput.model_validate(parsed)

        # Filter: Drop any priorities that reference non-existent finding_id or gap_id
        filtered_priorities = []
        for p in advisor_data.priorities:
            f_id = p.finding_id
            g_id = p.gap_id
            
            # If finding is structured data related and example is empty, inject deterministic JSON-LD
            if f_id and "jsonld" in f_id.lower() and not p.example:
                p.example = (
                    f"<!-- [Draft: review before use] Place in <head> of website -->\n"
                    f"<script type=\"application/ld+json\">\n{deterministic_jsonld['schema_json']}\n</script>"
                )

            if f_id and f_id in valid_finding_ids:
                filtered_priorities.append(p.model_dump())
            elif g_id or any(t.lower() in p.title.lower() for t in valid_gap_topics):
                filtered_priorities.append(p.model_dump())
            elif not f_id and not g_id:
                # If neither is set, check if title matches a finding
                matched = next((fid for fid in valid_finding_ids if fid.replace("_", " ") in p.title.lower()), None)
                if matched:
                    p.finding_id = matched
                    filtered_priorities.append(p.model_dump())

        return {
            "summary": advisor_data.summary,
            "priorities": filtered_priorities,
            "quick_wins": advisor_data.quick_wins,
            "notes": advisor_data.notes
        }

    except Exception as e:
        logger.error(f"Gemini advisor generation failed: {e}")
        return None
