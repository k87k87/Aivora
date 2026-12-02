import uuid
import asyncio
import logging
from typing import Dict, Any, List, Optional
from fastapi import APIRouter, HTTPException, BackgroundTasks
from app.models import RunCheckRequest, CheckStatusResponse, BusinessProfile
from app.channels import get_channel_adapter
from app.services.scoring import calculate_scoring_summary
from app.services.matcher import extract_clean_domain, normalize_search_query
from app.db import create_run, update_run_progress, save_result, complete_run, get_run, delete_run, create_audit

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/checks", tags=["Checks"])

async def execute_check_run_task(
    run_id: str,
    website_url: str,
    profile_dict: Dict[str, Any],
    channels: List[str],
    prompts_dict: List[Dict[str, Any]],
    depth: str = "deep",
    bypass_cache: bool = True,
    concurrency: int = 12,
    audit_id: Optional[str] = None
):
    profile = BusinessProfile(**profile_dict)
    total_checks = len(prompts_dict) * len(channels)
    done_count = 0
    all_results: List[Dict[str, Any]] = []
    db_lock = asyncio.Lock()

    # Launch website / presence audit concurrently in background
    audit_task = None
    if audit_id:
        try:
            from app.routers.audits import _execute_audit_pipeline
            audit_task = asyncio.create_task(
                _execute_audit_pipeline(
                    audit_id=audit_id,
                    mode="website" if website_url else "presence",
                    website_url=website_url,
                    domain=extract_clean_domain(website_url) if website_url else None,
                    profile=profile_dict,
                    run_id=run_id,
                    bypass_cache=bypass_cache
                )
            )
            logger.info(f"Concurrently started audit pipeline {audit_id} alongside check run {run_id}")
        except Exception as e:
            logger.error(f"Failed to start concurrent audit task: {e}")

    try:
        update_run_progress(run_id, 0, "running")

        # Worker queue
        queue: asyncio.Queue = asyncio.Queue()
        for p in prompts_dict:
            prompt_text = normalize_search_query(p.get("text", ""))
            cat = p.get("category", "generic")
            for ch in channels:
                queue.put_nowait({
                    "prompt": prompt_text,
                    "category": cat,
                    "channel": ch
                })

        async def worker(worker_id: int):
            nonlocal done_count
            while True:
                try:
                    item = queue.get_nowait()
                except asyncio.QueueEmpty:
                    break

                prompt_text = item["prompt"]
                cat = item["category"]
                ch = item["channel"]

                adapter = get_channel_adapter(ch)
                try:
                    res = await adapter.run(
                        prompt=prompt_text, 
                        business=profile, 
                        bypass_cache=bypass_cache,
                        depth=depth,
                        target_website=website_url
                    )
                except Exception as ex:
                    logger.error(f"[Worker-{worker_id}] Error in channel {ch} for prompt '{prompt_text}': {ex}")
                    res = {
                        "channel": ch,
                        "prompt": prompt_text,
                        "found": False,
                        "rank": None,
                        "bucket": "not_in_top_10" if depth == "quick" else "not_in_top_50",
                        "rank_type": "not_found",
                        "match_type": None,
                        "matched_url": None,
                        "page_found": None,
                        "pages_scanned": 1,
                        "local_pack_rank": None,
                        "cited": False,
                        "mentioned": False,
                        "matched_name": None,
                        "match_score": None,
                        "competitors": [],
                        "competitors_detail": [],
                        "error": str(ex)
                    }

                res["category"] = cat

                async with db_lock:
                    all_results.append(res)
                    save_result(run_id, res)
                    done_count += 1
                    update_run_progress(run_id, done_count, "running")

                queue.task_done()

        num_workers = min(concurrency, max(1, total_checks))
        logger.info(f"Starting run {run_id} ({depth} mode) with {num_workers} workers across {total_checks} tasks")
        workers = [asyncio.create_task(worker(i + 1)) for i in range(num_workers)]
        await asyncio.gather(*workers)

        # Compute summary
        summary = calculate_scoring_summary(all_results, channels)

        # Await concurrent audit pipeline with a safe timeout so checks never hang
        if audit_task:
            try:
                logger.info(f"Awaiting concurrent audit completion for run {run_id} (max 20s)...")
                await asyncio.wait_for(audit_task, timeout=20.0)
            except asyncio.TimeoutError:
                logger.warning(f"Audit pipeline still processing after 20s for run {run_id}; completing check run so results are immediately accessible.")
            except Exception as e:
                logger.error(f"Audit task error during check run {run_id}: {e}")

        complete_run(run_id, summary, "done")
        logger.info(f"Run {run_id} completed successfully with visibility {summary.get('overall_visibility_score')}%")

    except Exception as e:
        logger.error(f"Run {run_id} failed with critical exception: {e}")
        partial_summary = calculate_scoring_summary(all_results, channels) if all_results else None
        complete_run(run_id, partial_summary, "failed", error=str(e))

@router.post("/run")
async def run_check(req: RunCheckRequest, background_tasks: BackgroundTasks):
    if not req.prompts:
        raise HTTPException(status_code=400, detail="At least one prompt is required.")
    if not req.channels:
        raise HTTPException(status_code=400, detail="At least one channel must be selected.")

    selected_channels = [c for c in req.channels if c in ["google", "ai_proxy", "chatgpt", "claude"]]
    if not selected_channels:
        selected_channels = ["google", "ai_proxy"]

    run_id = str(uuid.uuid4())
    audit_id = str(uuid.uuid4())
    prompts_list = [{**p.model_dump(), "text": normalize_search_query(p.text)} for p in req.prompts]
    profile_dict = req.profile.model_dump()
    domain = extract_clean_domain(req.website_url) if req.website_url else None
    total_steps = len(prompts_list) * len(selected_channels)

    # Legacy business dictionary for compatibility
    loc = req.profile.location
    biz_dict = {
        "name": req.profile.business_name,
        "type": req.profile.business_type,
        "country": loc.country or "India",
        "city": loc.city or "",
        "area": loc.area or "",
        "website": req.website_url or ""
    }

    create_run(
        run_id=run_id,
        business=biz_dict,
        channels=selected_channels,
        prompts=prompts_list,
        total=total_steps,
        website_url=req.website_url,
        domain=domain,
        profile=profile_dict,
        depth=req.depth
    )

    create_audit(
        audit_id=audit_id,
        mode="website" if req.website_url else "presence",
        business=profile_dict,
        website_url=req.website_url,
        domain=domain,
        run_id=run_id
    )
    
    background_tasks.add_task(
        execute_check_run_task,
        run_id,
        req.website_url,
        profile_dict,
        selected_channels,
        prompts_list,
        req.depth,
        req.bypass_cache,
        concurrency=12,
        audit_id=audit_id
    )

    return {"run_id": run_id, "audit_id": audit_id}

@router.get("/{run_id}", response_model=CheckStatusResponse)
async def get_check_status(run_id: str):
    run_data = get_run(run_id)
    if not run_data:
        raise HTTPException(status_code=404, detail="Run not found.")
    return CheckStatusResponse(**run_data)

@router.delete("/{run_id}")
async def delete_check(run_id: str):
    success = delete_run(run_id)
    if not success:
        raise HTTPException(status_code=404, detail="Run not found.")
    return {"status": "deleted", "run_id": run_id}
