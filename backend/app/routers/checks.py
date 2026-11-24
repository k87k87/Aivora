import uuid
import asyncio
import logging
from typing import Dict, Any, List
from fastapi import APIRouter, HTTPException, BackgroundTasks
from app.models import RunCheckRequest, CheckStatusResponse
from app.channels import get_channel_adapter
from app.services.scoring import calculate_scoring_summary
from app.db import create_run, update_run_progress, save_result, complete_run, get_run, delete_run

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/checks", tags=["Checks"])

async def execute_check_run_task(
    run_id: str,
    business_dict: Dict[str, Any],
    channels: List[str],
    prompts_dict: List[Dict[str, Any]],
    bypass_cache: bool = False,
    concurrency: int = 16
):
    from app.models import BusinessInput
    business = BusinessInput(**business_dict)
    total_checks = len(prompts_dict) * len(channels)
    done_count = 0
    all_results: List[Dict[str, Any]] = []
    db_lock = asyncio.Lock()

    try:
        update_run_progress(run_id, 0, "running")

        # High-throughput asynchronous worker queue
        queue: asyncio.Queue = asyncio.Queue()
        for p in prompts_dict:
            prompt_text = p.get("text", "")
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
                    res = await adapter.run(prompt=prompt_text, business=business, bypass_cache=bypass_cache)
                except Exception as ex:
                    logger.error(f"[Worker-{worker_id}] Error running channel {ch} for prompt '{prompt_text}': {ex}")
                    res = {
                        "channel": ch,
                        "prompt": prompt_text,
                        "found": False,
                        "rank": None,
                        "rank_type": "not_found",
                        "source_url": None,
                        "matched_name": None,
                        "match_score": None,
                        "competitors": [],
                        "competitors_detail": [],
                        "raw_text": None,
                        "error": str(ex)
                    }

                res["category"] = cat

                # Thread/async safe DB commit and progress broadcast
                async with db_lock:
                    all_results.append(res)
                    save_result(run_id, res)
                    done_count += 1
                    update_run_progress(run_id, done_count, "running")

                queue.task_done()

        # Spawn concurrent workers pool
        num_workers = min(concurrency, max(1, total_checks))
        logger.info(f"Starting run {run_id} with {num_workers} concurrent queue workers across {total_checks} tasks")
        workers = [asyncio.create_task(worker(i + 1)) for i in range(num_workers)]
        await asyncio.gather(*workers)

        # Compute summary
        summary = calculate_scoring_summary(all_results, channels)
        complete_run(run_id, summary, "done")
        logger.info(f"Run {run_id} finished successfully with score {summary.get('overall_visibility_score')}%")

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

    # Filter out stubs if someone sent them, or let them execute and report disabled
    selected_channels = [c for c in req.channels if c in ["google", "ai_proxy", "chatgpt", "claude"]]
    if not selected_channels:
        selected_channels = ["google", "ai_proxy"]

    run_id = str(uuid.uuid4())
    prompts_list = [p.model_dump() for p in req.prompts]
    business_dict = req.business.model_dump()
    total_steps = len(prompts_list) * len(selected_channels)

    create_run(run_id, business_dict, selected_channels, prompts_list, total_steps)
    
    # Launch background task
    background_tasks.add_task(
        execute_check_run_task,
        run_id,
        business_dict,
        selected_channels,
        prompts_list,
        req.bypass_cache
    )

    return {"run_id": run_id}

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
