import uuid
import asyncio
import logging
from typing import Optional, Any, Literal
from fastapi import APIRouter, HTTPException, BackgroundTasks, Query
from pydantic import BaseModel

from app.config_audit import audit_config
from app.services.site_analyzer import normalize_url
from app.services.audit.crawler import AuditCrawler, get_registered_domain
from app.services.audit.registry import run_all_checks, get_audit_metadata
from app.services.audit.scoring import calculate_audit_scores
from app.services.audit.gap_analysis import analyze_content_gaps
from app.services.audit.presence import PresenceAuditService
from app.services.audit.advisor import generate_audit_advice
from app.services.audit.compare import compare_audits
from app.db import (
    create_audit,
    update_audit_progress,
    update_audit_status,
    save_audit_pages,
    save_audit_findings,
    save_audit_gaps,
    save_audit_advice,
    get_audit,
    get_audit_pages,
    get_audits_history,
    is_audit_running_for_domain,
    get_latest_completed_audit_for_domain,
    get_latest_audit_for_run,
    get_run
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/audits", tags=["Audits"])

class CreateAuditRequest(BaseModel):
    run_id: Optional[str] = None
    website_url: Optional[str] = None
    profile: Any
    mode: Literal["website", "presence"] = "website"
    parent_audit_id: Optional[str] = None

class CreateAuditResponse(BaseModel):
    audit_id: str
    mode: str
    status: str
    message: str

async def _execute_audit_pipeline(
    audit_id: str,
    mode: str,
    website_url: Optional[str],
    domain: Optional[str],
    profile: Any,
    run_id: Optional[str],
    bypass_cache: bool = False
):
    """Asynchronous background worker executing full audit pipeline."""
    try:
        # Load run data if run_id provided
        run_data = get_run(run_id) if run_id else None
        run_summary = run_data.get("summary") if run_data else None
        run_results = run_data.get("results") if run_data else []

        if mode == "presence":
            # PRESENCE AUDIT (For businesses with no website)
            update_audit_progress(audit_id, "discovering_pages", 20, 100, "")
            presence_svc = PresenceAuditService(profile)
            presence_result = await presence_svc.run()
            
            update_audit_progress(audit_id, "analysing_gaps", 70, 100, "")
            findings = presence_result.get("findings", [])
            scores = calculate_audit_scores(findings, run_summary)
            
            save_audit_findings(audit_id, findings)
            update_audit_status(
                audit_id=audit_id,
                status="done",
                scores=scores,
                presence=presence_result
            )
            return

        # WEBSITE AUDIT
        clean_url = normalize_url(website_url)

        async def progress_hook(stage: str, done: int, total: int, current_url: str = ""):
            update_audit_progress(audit_id, stage, done, total, current_url)

        # 1. Crawl website
        crawler = AuditCrawler(start_url=clean_url, on_progress=progress_hook)
        try:
            crawl_data = await asyncio.wait_for(
                crawler.crawl(),
                timeout=min(float(audit_config.TIMEOUT_SECONDS), 40.0)
            )
        except asyncio.TimeoutError:
            logger.warning(f"Audit {audit_id} crawl hit timeout; continuing with collected partial pages.")
            crawl_data = {
                "start_url": clean_url,
                "registered_domain": domain,
                "pages": crawler.pages,
                "skipped_pages": crawler.skipped_pages,
                "site": {
                    "https_enforced": True,
                    "http_to_https_redirect": True,
                    "www_consistency": True,
                    "custom_404": False,
                    "robots_txt": {"present": False, "blocks_googlebot": False},
                    "sitemap": {"present": False, "url_count": 0},
                    "broken_links": {"checked_count": 0, "broken_internal": [], "broken_external": []}
                }
            }

        # Save pages to DB
        pages_to_save = []
        for p in crawl_data["pages"]:
            pages_to_save.append({
                "url": p.get("url"),
                "status": p.get("status"),
                "title": p.get("title"),
                "word_count": p.get("word_count", 0),
                "issue_count": 0,
                "facts": p,
                "skipped_reason": None
            })
        for sp in crawl_data.get("skipped_pages", []):
            pages_to_save.append({
                "url": sp.get("url"),
                "status": 0,
                "title": "Skipped",
                "word_count": 0,
                "issue_count": 1,
                "facts": {},
                "skipped_reason": sp.get("reason")
            })
        save_audit_pages(audit_id, pages_to_save)

        # 3. Evaluate Checks
        findings = run_all_checks(
            site_facts=crawl_data,
            profile=profile,
            run_summary=run_summary
        )

        # Compute scores & priority ordering
        scores = calculate_audit_scores(findings, run_summary)
        save_audit_findings(audit_id, findings)
        update_audit_status(
            audit_id=audit_id,
            status="running",
            scores=scores
        )

        # 4. Content Gap Analysis
        await progress_hook("analysing_gaps", 90, 100, "")

        # If attached to a check run, wait briefly for prompt checks to complete so gap analysis has live ranking data
        if run_id:
            for _ in range(120):  # up to 60 seconds
                r_info = get_run(run_id)
                if r_info:
                    r_done = r_info.get("progress", {}).get("done", 0)
                    r_tot = r_info.get("progress", {}).get("total", 0)
                    r_stat = r_info.get("status", "")
                    if r_stat in ("done", "failed") or (r_tot > 0 and r_done >= r_tot):
                        break
                await asyncio.sleep(0.5)

            # Reload updated run data with all prompt results and competitors
            run_data = get_run(run_id)
            run_summary = run_data.get("summary") if run_data else None
            run_results = run_data.get("results") if run_data else []

            # Re-evaluate scores with verified run_summary
            if run_summary:
                scores = calculate_audit_scores(findings, run_summary)
                save_audit_findings(audit_id, findings)
                update_audit_status(
                    audit_id=audit_id,
                    status="running",
                    scores=scores
                )

        missed_prompts = []
        if run_results:
            missed_prompts = [
                r for r in run_results
                if not r.get("found") or (r.get("rank") and r.get("rank") > 10)
            ]
        
        gaps = await analyze_content_gaps(
            missed_prompts=missed_prompts,
            crawled_pages=crawl_data["pages"],
            profile=profile,
            run_results=run_results
        )
        save_audit_gaps(audit_id, gaps)

        # 5. Strategic Advice with Gemini
        await progress_hook("writing_plan", 95, 100, "")
        top_failing_findings = [f for f in findings if f.get("status") in ("fail", "warn")]
        advice_res = await generate_audit_advice(
            top_findings=top_failing_findings,
            scores=scores,
            gaps=gaps,
            profile=profile,
            website_url=clean_url,
            run_summary=run_summary,
            crawled_pages=crawl_data["pages"]
        )
        if advice_res:
            save_audit_advice(audit_id, advice_res)

        # Finalize
        update_audit_status(
            audit_id=audit_id,
            status="done",
            scores=scores,
            pagespeed=None
        )

    except Exception as e:
        logger.error(f"Audit {audit_id} failed with unhandled exception: {e}", exc_info=True)
        update_audit_status(
            audit_id=audit_id,
            status="failed",
            error=str(e)
        )

@router.get("/meta")
async def get_metadata():
    """Returns dynamic schema definitions for categories, severities, efforts, statuses, and stages."""
    return get_audit_metadata()

@router.post("", response_model=CreateAuditResponse)
async def create_new_audit(
    payload: CreateAuditRequest,
    background_tasks: BackgroundTasks
):
    """Initiates a background website or presence audit."""
    mode = payload.mode
    website_url = payload.website_url
    domain = None

    if mode == "website":
        if not website_url:
            raise HTTPException(status_code=400, detail="website_url is required for website audits.")
        try:
            norm_url = normalize_url(website_url)
            domain = get_registered_domain(norm_url)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Invalid website URL: {e}")

        # Domain concurrency guard
        if domain and is_audit_running_for_domain(domain):
            raise HTTPException(
                status_code=409,
                detail=f"An audit is already actively running for domain '{domain}'. Please wait for it to complete."
            )

    audit_id = str(uuid.uuid4())
    create_audit(
        audit_id=audit_id,
        mode=mode,
        business=payload.profile if isinstance(payload.profile, dict) else payload.profile.model_dump(),
        website_url=website_url,
        domain=domain,
        run_id=payload.run_id,
        parent_audit_id=payload.parent_audit_id
    )

    background_tasks.add_task(
        _execute_audit_pipeline,
        audit_id=audit_id,
        mode=mode,
        website_url=website_url,
        domain=domain,
        profile=payload.profile,
        run_id=payload.run_id
    )

    return CreateAuditResponse(
        audit_id=audit_id,
        mode=mode,
        status="queued",
        message="Audit task initiated successfully."
    )

@router.get("/by-run/{run_id}")
async def get_audit_by_run(run_id: str):
    """Retrieve the latest audit created for a specific visibility run."""
    audit_stub = get_latest_audit_for_run(run_id)
    if not audit_stub:
        raise HTTPException(status_code=404, detail="No audit found for this run_id.")
    full_audit = get_audit(audit_stub["id"])
    return full_audit or audit_stub

@router.get("/{audit_id}")
async def get_audit_details(audit_id: str):
    """Retrieve live status, findings, gaps, advice, and score deltas for an audit."""
    audit = get_audit(audit_id)
    if not audit:
        raise HTTPException(status_code=404, detail="Audit not found.")

    # Calculate delta if previous completed audit exists for this domain
    delta_info = None
    domain = audit.get("domain")
    if domain and audit.get("status") == "done":
        prev = get_latest_completed_audit_for_domain(domain, exclude_id=audit_id)
        if prev:
            curr_score = audit.get("scores", {}).get("overall", 0)
            prev_score = prev.get("scores", {}).get("overall", 0)
            delta_info = {
                "previous_audit_id": prev["id"],
                "delta": curr_score - prev_score,
                "previous_score": prev_score
            }

    audit["delta_info"] = delta_info
    return audit

@router.get("/{audit_id}/pages")
async def get_pages_for_audit(audit_id: str):
    """Retrieve table of crawled pages with per-page facts and issue counts."""
    audit = get_audit(audit_id)
    if not audit:
        raise HTTPException(status_code=404, detail="Audit not found.")
    pages = get_audit_pages(audit_id)
    return {"audit_id": audit_id, "pages": pages, "total": len(pages)}

@router.post("/{audit_id}/rescan", response_model=CreateAuditResponse)
async def rescan_audit(
    audit_id: str,
    background_tasks: BackgroundTasks
):
    """Trigger a fresh re-scan of the site, establishing a parent-child comparison relationship."""
    old_audit = get_audit(audit_id)
    if not old_audit:
        raise HTTPException(status_code=404, detail="Audit not found.")

    new_id = str(uuid.uuid4())
    create_audit(
        audit_id=new_id,
        mode=old_audit["mode"],
        business=old_audit["business"],
        website_url=old_audit.get("website_url"),
        domain=old_audit.get("domain"),
        run_id=old_audit.get("run_id"),
        parent_audit_id=audit_id
    )

    background_tasks.add_task(
        _execute_audit_pipeline,
        audit_id=new_id,
        mode=old_audit["mode"],
        website_url=old_audit.get("website_url"),
        domain=old_audit.get("domain"),
        profile=old_audit["business"],
        run_id=old_audit.get("run_id"),
        bypass_cache=True
    )

    return CreateAuditResponse(
        audit_id=new_id,
        mode=old_audit["mode"],
        status="queued",
        message="Re-scan initiated with parent comparison link."
    )

@router.get("/{audit_id}/compare/{other_id}")
async def compare_two_audits(audit_id: str, other_id: str):
    """Compare two audits to calculate fixed, new, and unchanged issues along with score deltas."""
    audit_a = get_audit(audit_id)
    audit_b = get_audit(other_id)
    if not audit_a or not audit_b:
        raise HTTPException(status_code=404, detail="One or both audits not found.")
    return compare_audits(audit_a, audit_b)

@router.post("/{audit_id}/advice/retry")
async def retry_audit_advice(audit_id: str):
    """Re-executes Gemini AI advice generation on existing audit findings without re-crawling."""
    audit = get_audit(audit_id)
    if not audit:
        raise HTTPException(status_code=404, detail="Audit not found.")
    if audit.get("status") != "done":
        raise HTTPException(status_code=400, detail="Cannot generate advice on incomplete audit.")

    findings = audit.get("findings", [])
    top_failing = [f for f in findings if f.get("status") in ("fail", "warn")]
    scores = audit.get("scores") or {}
    gaps = audit.get("gaps") or []
    profile = audit.get("business") or {}
    website_url = audit.get("website_url")

    # Fetch run summary if run_id exists
    run_summary = None
    if audit.get("run_id"):
        run_data = get_run(audit["run_id"])
        if run_data:
            run_summary = run_data.get("summary")

    pages = get_audit_pages(audit_id)
    crawled_facts = [p.get("facts", {}) for p in pages if p.get("facts")]

    advice = await generate_audit_advice(
        top_findings=top_failing,
        scores=scores,
        gaps=gaps,
        profile=profile,
        website_url=website_url,
        run_summary=run_summary,
        crawled_pages=crawled_facts
    )

    if not advice:
        raise HTTPException(status_code=503, detail="Gemini advice service is currently unavailable. Please try again.")

    save_audit_advice(audit_id, advice)
    return {"audit_id": audit_id, "advice": advice}

@router.get("")
async def get_audit_history(
    domain: Optional[str] = Query(None, description="Filter audits by registered domain"),
    limit: int = Query(50, ge=1, le=100)
):
    """Retrieve audit history list."""
    history = get_audits_history(domain=domain, limit=limit)
    return history
