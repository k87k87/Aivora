import io
import csv
import logging
from typing import List
from fastapi import APIRouter, HTTPException, Response
from app.models import RunHistoryItem
from app.db import get_all_runs, get_run, delete_run, clear_cache

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/runs", tags=["Runs"])

@router.post("/cache/clear")
async def clear_cache_endpoint():
    count = clear_cache()
    return {"status": "cleared", "deleted_entries": count}

@router.get("", response_model=List[RunHistoryItem])
async def list_runs():
    runs = get_all_runs(limit=100)
    return [RunHistoryItem(**r) for r in runs]

@router.delete("/{run_id}")
async def delete_run_endpoint(run_id: str):
    success = delete_run(run_id)
    if not success:
        raise HTTPException(status_code=404, detail="Run not found.")
    return {"status": "deleted", "run_id": run_id}

@router.get("/{run_id}/export.pdf")
async def export_run_pdf(run_id: str):
    run_data = get_run(run_id)
    if not run_data:
        raise HTTPException(status_code=404, detail="Run not found.")

    from app.services.pdf_generator import generate_pdf_report
    pdf_bytes = generate_pdf_report(run_data)

    business = run_data.get("business", {}) or {}
    profile = run_data.get("profile", {}) or {}
    biz_name = profile.get("business_name") or business.get("name") or "report"
    safe_name = "".join(c for c in biz_name if c.isalnum() or c in ("-", "_")).strip() or "audit"
    filename = f"{safe_name}_visibility_audit_{run_id[:8]}.pdf"

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'}
    )

@router.get("/{run_id}/export.csv")
async def export_run_csv(run_id: str):
    run_data = get_run(run_id)
    if not run_data:
        raise HTTPException(status_code=404, detail="Run not found.")

    output = io.StringIO()
    writer = csv.writer(output)

    # Header metadata
    business = run_data.get("business", {}) or {}
    profile = run_data.get("profile", {}) or {}
    summary = run_data.get("summary", {}) or {}
    audit = run_data.get("audit") or {}
    audit_scores = audit.get("scores", {}) if audit else {}

    biz_name = profile.get("business_name") or business.get("name") or "N/A"
    biz_type = profile.get("business_type") or business.get("type") or "N/A"
    city = profile.get("location", {}).get("city") or business.get("city") or ""
    country = profile.get("location", {}).get("country") or business.get("country") or ""

    audit_overall = audit_scores.get("overall")
    audit_coverage = audit_scores.get("coverage")

    writer.writerow(["AI Visibility Checker - Export Report"])
    writer.writerow(["Business Name", biz_name])
    writer.writerow(["Type", biz_type])
    writer.writerow(["Location", f"{city}, {country}".strip(", ")])
    writer.writerow(["Overall Visibility Score", f"{summary.get('overall_visibility_score', 0)}%"])
    writer.writerow(["Website Technical Audit Score", f"{audit_overall}%" if audit_overall is not None else "N/A"])
    writer.writerow(["Average Rank When Found", summary.get("average_rank") or "N/A"])
    writer.writerow(["Exported At", run_data.get("completed_at") or run_data.get("created_at")])
    writer.writerow([])

    # Table columns
    writer.writerow([
        "Prompt",
        "Category",
        "Channel",
        "Status",
        "Rank",
        "Bucket",
        "Rank Type",
        "Match Type",
        "Matched URL",
        "Page Found",
        "Pages Scanned",
        "Local Pack Rank",
        "Cited",
        "Mentioned",
        "Top Competitors"
    ])

    results = run_data.get("results", [])
    for r in results:
        comps = "; ".join(r.get("competitors", []))
        writer.writerow([
            r.get("prompt", ""),
            r.get("category", "generic"),
            r.get("channel", ""),
            "Found" if r.get("found") else "Not Found",
            r.get("rank") if r.get("rank") is not None else "N/A",
            r.get("bucket", "not_in_top_50"),
            r.get("rank_type", "not_found"),
            r.get("match_type") or "",
            r.get("matched_url") or "",
            r.get("page_found") or "",
            r.get("pages_scanned", 1),
            r.get("local_pack_rank") or "",
            "Yes" if r.get("cited") else "No",
            "Yes" if r.get("mentioned") else "No",
            comps
        ])

    csv_content = output.getvalue()
    filename = f"visibility_report_{run_id[:8]}.csv"

    return Response(
        content=csv_content,
        media_type="text/csv",
        headers={
            "Content-Disposition": f"attachment; filename={filename}",
            "Access-Control-Expose-Headers": "Content-Disposition"
        }
    )

@router.get("/{run_id}/export.pdf")
async def export_run_pdf(run_id: str):
    run_data = get_run(run_id)
    if not run_data:
        raise HTTPException(status_code=404, detail="Run not found.")

    from app.services.pdf_generator import generate_pdf_report
    try:
        pdf_bytes = generate_pdf_report(run_data)
    except Exception as e:
        logger.error(f"Failed to generate PDF report for run {run_id}: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to generate PDF report: {e}")

    biz_name = (run_data.get("profile", {}) or {}).get("business_name") or (run_data.get("business", {}) or {}).get("name") or "business"
    safe_name = "".join(c for c in biz_name.lower().replace(" ", "_") if c.isalnum() or c == "_")[:24]
    filename = f"{safe_name}_ai_visibility_audit_report_{run_id[:8]}.pdf"

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename={filename}",
            "Access-Control-Expose-Headers": "Content-Disposition"
        }
    )
