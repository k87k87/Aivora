import json
import hashlib
import logging
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from typing import Optional, List, Dict, Any
import psycopg2
from psycopg2.extras import RealDictCursor
from psycopg2.pool import ThreadedConnectionPool
from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
from app.config import settings

logger = logging.getLogger(__name__)

_pool: Optional[ThreadedConnectionPool] = None

def get_pool() -> ThreadedConnectionPool:
    global _pool
    if _pool is None or _pool.closed:
        _pool = ThreadedConnectionPool(
            minconn=1,
            maxconn=20,
            host=settings.POSTGRES_HOST,
            port=settings.POSTGRES_PORT,
            user=settings.POSTGRES_USER,
            password=settings.POSTGRES_PASSWORD,
            dbname=settings.POSTGRES_DB
        )
    return _pool

@contextmanager
def get_connection():
    pool = get_pool()
    conn = pool.getconn()
    try:
        yield conn
    finally:
        pool.putconn(conn)

def init_db():
    # 1. Connect to postgres admin database to ensure target DB exists
    try:
        admin_conn = psycopg2.connect(
            host=settings.POSTGRES_HOST,
            port=settings.POSTGRES_PORT,
            user=settings.POSTGRES_USER,
            password=settings.POSTGRES_PASSWORD,
            dbname="postgres"
        )
        admin_conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
        with admin_conn.cursor() as cur:
            cur.execute("SELECT 1 FROM pg_database WHERE datname = %s", (settings.POSTGRES_DB,))
            if not cur.fetchone():
                cur.execute(f'CREATE DATABASE "{settings.POSTGRES_DB}"')
                logger.info(f"Database {settings.POSTGRES_DB} created successfully.")
        admin_conn.close()
    except Exception as e:
        logger.warning(f"Admin check for database {settings.POSTGRES_DB}: {e}")

    # 2. Connect to the target DB and create tables
    with get_connection() as conn:
        with conn.cursor() as cursor:
            # Runs table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS runs (
                    id VARCHAR(64) PRIMARY KEY,
                    business_json TEXT NOT NULL,
                    channels_json TEXT NOT NULL,
                    prompts_json TEXT NOT NULL,
                    status VARCHAR(32) NOT NULL,
                    progress_done INTEGER DEFAULT 0,
                    progress_total INTEGER DEFAULT 0,
                    summary_json TEXT,
                    error TEXT,
                    created_at VARCHAR(64) NOT NULL,
                    completed_at VARCHAR(64)
                );
            """)

            # Results table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS results (
                    id SERIAL PRIMARY KEY,
                    run_id VARCHAR(64) NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
                    prompt TEXT NOT NULL,
                    category VARCHAR(64),
                    channel VARCHAR(64) NOT NULL,
                    found INTEGER NOT NULL,
                    rank INTEGER,
                    rank_type VARCHAR(64),
                    source_url TEXT,
                    matched_name TEXT,
                    match_score REAL,
                    competitors_json TEXT,
                    competitors_detail_json TEXT,
                    error TEXT,
                    created_at VARCHAR(64) NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_results_run_id ON results (run_id);
            """)

            # Cache table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS cache (
                    cache_key VARCHAR(128) PRIMARY KEY,
                    channel VARCHAR(64) NOT NULL,
                    prompt TEXT NOT NULL,
                    location TEXT NOT NULL,
                    data_json TEXT NOT NULL,
                    created_at VARCHAR(64) NOT NULL,
                    expires_at VARCHAR(64) NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_cache_expires_at ON cache (expires_at);
            """)

            # Apply migrations for new profile and scan columns
            cursor.execute("""
                ALTER TABLE runs ADD COLUMN IF NOT EXISTS website_url TEXT;
                ALTER TABLE runs ADD COLUMN IF NOT EXISTS domain VARCHAR(128);
                ALTER TABLE runs ADD COLUMN IF NOT EXISTS profile_json TEXT;
                ALTER TABLE runs ADD COLUMN IF NOT EXISTS depth VARCHAR(32) DEFAULT 'deep';

                ALTER TABLE results ADD COLUMN IF NOT EXISTS bucket VARCHAR(32) DEFAULT 'not_in_top_50';
                ALTER TABLE results ADD COLUMN IF NOT EXISTS match_type VARCHAR(32);
                ALTER TABLE results ADD COLUMN IF NOT EXISTS matched_url TEXT;
                ALTER TABLE results ADD COLUMN IF NOT EXISTS page_found INTEGER;
                ALTER TABLE results ADD COLUMN IF NOT EXISTS pages_scanned INTEGER DEFAULT 1;
                ALTER TABLE results ADD COLUMN IF NOT EXISTS local_pack_rank INTEGER;
                ALTER TABLE results ADD COLUMN IF NOT EXISTS cited INTEGER DEFAULT 0;
                ALTER TABLE results ADD COLUMN IF NOT EXISTS mentioned INTEGER DEFAULT 0;

                -- Audits table
                CREATE TABLE IF NOT EXISTS audits (
                    id VARCHAR(64) PRIMARY KEY,
                    run_id VARCHAR(64) REFERENCES runs(id) ON DELETE SET NULL,
                    parent_audit_id VARCHAR(64) REFERENCES audits(id) ON DELETE SET NULL,
                    mode VARCHAR(32) NOT NULL,
                    website_url TEXT,
                    domain VARCHAR(128),
                    business_json TEXT NOT NULL,
                    status VARCHAR(32) NOT NULL,
                    stage VARCHAR(64),
                    progress_done INTEGER DEFAULT 0,
                    progress_total INTEGER DEFAULT 0,
                    current_url TEXT,
                    scores_json TEXT,
                    pagespeed_json TEXT,
                    presence_json TEXT,
                    error TEXT,
                    created_at VARCHAR(64) NOT NULL,
                    completed_at VARCHAR(64)
                );
                ALTER TABLE audits ADD COLUMN IF NOT EXISTS parent_audit_id VARCHAR(64);
                ALTER TABLE audits ADD COLUMN IF NOT EXISTS mode VARCHAR(32) DEFAULT 'website';
                ALTER TABLE audits ADD COLUMN IF NOT EXISTS domain VARCHAR(128);
                ALTER TABLE audits ADD COLUMN IF NOT EXISTS business_json TEXT;
                ALTER TABLE audits ADD COLUMN IF NOT EXISTS stage VARCHAR(64);
                ALTER TABLE audits ADD COLUMN IF NOT EXISTS progress_done INTEGER DEFAULT 0;
                ALTER TABLE audits ADD COLUMN IF NOT EXISTS progress_total INTEGER DEFAULT 0;
                ALTER TABLE audits ADD COLUMN IF NOT EXISTS current_url TEXT;
                ALTER TABLE audits ADD COLUMN IF NOT EXISTS scores_json TEXT;
                ALTER TABLE audits ADD COLUMN IF NOT EXISTS pagespeed_json TEXT;
                ALTER TABLE audits ADD COLUMN IF NOT EXISTS presence_json TEXT;

                CREATE INDEX IF NOT EXISTS idx_audits_domain ON audits (domain);
                CREATE INDEX IF NOT EXISTS idx_audits_run_id ON audits (run_id);
                CREATE INDEX IF NOT EXISTS idx_audits_status ON audits (status);
                CREATE INDEX IF NOT EXISTS idx_audits_created_at ON audits (created_at);

                CREATE TABLE IF NOT EXISTS audit_pages (
                    id SERIAL PRIMARY KEY,
                    audit_id VARCHAR(64) NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
                    url TEXT NOT NULL,
                    status INTEGER,
                    title TEXT,
                    word_count INTEGER DEFAULT 0,
                    issue_count INTEGER DEFAULT 0,
                    facts_json TEXT,
                    skipped_reason TEXT,
                    created_at VARCHAR(64) NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_audit_pages_audit_id ON audit_pages (audit_id);

                CREATE TABLE IF NOT EXISTS audit_findings (
                    id SERIAL PRIMARY KEY,
                    audit_id VARCHAR(64) NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
                    check_id VARCHAR(64) NOT NULL,
                    category VARCHAR(64) NOT NULL,
                    title TEXT NOT NULL,
                    status VARCHAR(32) NOT NULL,
                    severity VARCHAR(32) NOT NULL,
                    affects_json TEXT,
                    effort VARCHAR(32),
                    evidence TEXT,
                    pages_json TEXT,
                    data_json TEXT,
                    priority_score REAL DEFAULT 0.0,
                    created_at VARCHAR(64) NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_audit_findings_audit_id ON audit_findings (audit_id);
                CREATE INDEX IF NOT EXISTS idx_audit_findings_category ON audit_findings (category);

                CREATE TABLE IF NOT EXISTS audit_gaps (
                    id SERIAL PRIMARY KEY,
                    audit_id VARCHAR(64) NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
                    prompt TEXT NOT NULL,
                    topic TEXT NOT NULL,
                    coverage VARCHAR(32) NOT NULL,
                    best_page TEXT,
                    evidence TEXT,
                    suggestion_json TEXT,
                    created_at VARCHAR(64) NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_audit_gaps_audit_id ON audit_gaps (audit_id);

                CREATE TABLE IF NOT EXISTS audit_advice (
                    id SERIAL PRIMARY KEY,
                    audit_id VARCHAR(64) NOT NULL REFERENCES audits(id) ON DELETE CASCADE,
                    summary TEXT,
                    priorities_json TEXT,
                    quick_wins_json TEXT,
                    notes_json TEXT,
                    raw_json TEXT,
                    created_at VARCHAR(64) NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_audit_advice_audit_id ON audit_advice (audit_id);
            """)
            conn.commit()
            logger.info("PostgreSQL database and tables initialized.")

# --- Cache Operations ---

def make_cache_key(channel: str, prompt: str, location: str, page: int = 1) -> str:
    norm = f"{channel.strip().lower()}:{prompt.strip().lower()}:{location.strip().lower()}:{page}"
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()

def get_cache(channel: str, prompt: str, location: str, page: int = 1) -> Optional[Dict[str, Any]]:
    key = make_cache_key(channel, prompt, location, page)
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        with get_connection() as conn:
            with conn.cursor(cursor_factory=RealDictCursor) as cursor:
                cursor.execute(
                    "SELECT data_json, expires_at FROM cache WHERE cache_key = %s AND expires_at > %s",
                    (key, now_iso)
                )
                row = cursor.fetchone()
                if row:
                    try:
                        return json.loads(row["data_json"])
                    except Exception:
                        return None
    except Exception as e:
        logger.error(f"Error reading cache: {e}")
    return None

def set_cache(channel: str, prompt: str, location: str, data: Dict[str, Any], ttl_hours: int = 24, page: int = 1):
    key = make_cache_key(channel, prompt, location, page)
    now = datetime.now(timezone.utc)
    expires = now + timedelta(hours=ttl_hours)
    try:
        with get_connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute("""
                    INSERT INTO cache (cache_key, channel, prompt, location, data_json, created_at, expires_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (cache_key) DO UPDATE SET
                        data_json = EXCLUDED.data_json,
                        expires_at = EXCLUDED.expires_at,
                        created_at = EXCLUDED.created_at
                """, (key, channel, prompt, location, json.dumps(data), now.isoformat(), expires.isoformat()))
                conn.commit()
    except Exception as e:
        logger.error(f"Error saving cache: {e}")

def clear_cache(channel: Optional[str] = None, location: Optional[str] = None) -> int:
    try:
        with get_connection() as conn:
            with conn.cursor() as cursor:
                if channel and location:
                    cursor.execute("DELETE FROM cache WHERE channel = %s AND location ILIKE %s", (channel, f"%{location}%"))
                elif channel:
                    cursor.execute("DELETE FROM cache WHERE channel = %s", (channel,))
                elif location:
                    cursor.execute("DELETE FROM cache WHERE location ILIKE %s", (f"%{location}%",))
                else:
                    cursor.execute("DELETE FROM cache")
                count = cursor.rowcount
                conn.commit()
                return count
    except Exception as e:
        logger.error(f"Error clearing cache: {e}")
        return 0

# --- Run Operations ---

def create_run(
    run_id: str, 
    business: Dict[str, Any], 
    channels: List[str], 
    prompts: List[Dict[str, Any]], 
    total: int,
    website_url: Optional[str] = None,
    domain: Optional[str] = None,
    profile: Optional[Dict[str, Any]] = None,
    depth: str = "deep"
):
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("""
                INSERT INTO runs (
                    id, business_json, channels_json, prompts_json, status, 
                    progress_done, progress_total, website_url, domain, profile_json, depth, created_at
                )
                VALUES (%s, %s, %s, %s, 'queued', 0, %s, %s, %s, %s, %s, %s)
            """, (
                run_id, 
                json.dumps(business), 
                json.dumps(channels), 
                json.dumps(prompts), 
                total,
                website_url,
                domain,
                json.dumps(profile) if profile else None,
                depth,
                now_iso
            ))
            conn.commit()

def update_run_progress(
    run_id: str, 
    done: int, 
    status: str = "running", 
    error: Optional[str] = None,
    current_prompt: Optional[str] = None,
    current_page: Optional[int] = None
):
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("""
                UPDATE runs 
                SET progress_done = %s, status = %s, error = COALESCE(%s, error)
                WHERE id = %s
            """, (done, status, error, run_id))
            conn.commit()

def save_result(run_id: str, result_dict: Dict[str, Any]):
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("""
                INSERT INTO results (
                    run_id, prompt, category, channel, found, rank, rank_type, 
                    source_url, matched_name, match_score, competitors_json, 
                    competitors_detail_json, bucket, match_type, matched_url,
                    page_found, pages_scanned, local_pack_rank, cited, mentioned,
                    error, created_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """, (
                run_id,
                result_dict.get("prompt", ""),
                result_dict.get("category", "generic"),
                result_dict.get("channel", ""),
                1 if result_dict.get("found") else 0,
                result_dict.get("rank"),
                result_dict.get("rank_type"),
                result_dict.get("source_url") or result_dict.get("matched_url"),
                result_dict.get("matched_name"),
                result_dict.get("match_score"),
                json.dumps(result_dict.get("competitors", [])),
                json.dumps(result_dict.get("competitors_detail", [])),
                result_dict.get("bucket", "not_in_top_50"),
                result_dict.get("match_type"),
                result_dict.get("matched_url"),
                result_dict.get("page_found"),
                result_dict.get("pages_scanned", 1),
                result_dict.get("local_pack_rank"),
                1 if result_dict.get("cited") else 0,
                1 if result_dict.get("mentioned") else 0,
                result_dict.get("error"),
                now_iso
            ))
            conn.commit()

def complete_run(run_id: str, summary: Dict[str, Any], status: str = "done", error: Optional[str] = None):
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("""
                UPDATE runs 
                SET status = %s, summary_json = %s, error = %s, completed_at = %s
                WHERE id = %s
            """, (status, json.dumps(summary) if summary else None, error, now_iso, run_id))
            conn.commit()

def get_run(run_id: str) -> Optional[Dict[str, Any]]:
    audit_id = None
    run_dict = None
    with get_connection() as conn:
        with conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute("SELECT * FROM runs WHERE id = %s", (run_id,))
            run_row = cursor.fetchone()
            if not run_row:
                return None
            
            cursor.execute("SELECT * FROM results WHERE run_id = %s ORDER BY id ASC", (run_id,))
            result_rows = cursor.fetchall()
            
            results = []
            for r in result_rows:
                competitors = []
                if r.get("competitors_json"):
                    try:
                        competitors = json.loads(r["competitors_json"])
                    except Exception:
                        competitors = []
                
                competitors_detail = []
                if r.get("competitors_detail_json"):
                    try:
                        competitors_detail = json.loads(r["competitors_detail_json"])
                    except Exception:
                        competitors_detail = []
                
                results.append({
                    "channel": r["channel"],
                    "prompt": r["prompt"],
                    "category": r.get("category", "generic"),
                    "found": bool(r["found"]),
                    "rank": r["rank"],
                    "bucket": r.get("bucket") or ("top_10" if (r["rank"] and r["rank"] <= 10) else ("top_11_50" if r["rank"] else "not_in_top_50")),
                    "rank_type": r["rank_type"] or "not_found",
                    "match_type": r.get("match_type"),
                    "matched_url": r.get("matched_url") or r.get("source_url"),
                    "page_found": r.get("page_found"),
                    "pages_scanned": r.get("pages_scanned", 1),
                    "local_pack_rank": r.get("local_pack_rank"),
                    "cited": bool(r.get("cited")),
                    "mentioned": bool(r.get("mentioned")),
                    "source_url": r.get("source_url") or r.get("matched_url"),
                    "matched_name": r.get("matched_name"),
                    "match_score": r.get("match_score"),
                    "competitors": competitors,
                    "competitors_detail": competitors_detail,
                    "error": r.get("error")
                })
                
            summary = None
            if run_row.get("summary_json"):
                try:
                    summary = json.loads(run_row["summary_json"])
                except Exception:
                    summary = None

            business = {}
            if run_row.get("business_json"):
                try:
                    business = json.loads(run_row["business_json"])
                except Exception:
                    business = {}

            profile = None
            if run_row.get("profile_json"):
                try:
                    profile = json.loads(run_row["profile_json"])
                except Exception:
                    profile = None

            channels = []
            if run_row.get("channels_json"):
                try:
                    channels = json.loads(run_row["channels_json"])
                except Exception:
                    channels = []

            # Check for linked audit
            cursor.execute("SELECT id FROM audits WHERE run_id = %s ORDER BY created_at DESC LIMIT 1", (run_id,))
            audit_row = cursor.fetchone()
            audit_id = audit_row["id"] if audit_row else None

            # Fallback by website URL / domain if this run lacked a direct audit link
            if not audit_id:
                w_url = run_row.get("website_url") or ""
                dom = run_row.get("domain") or ""
                cursor.execute("""
                    SELECT id FROM audits
                    WHERE (domain IS NOT NULL AND domain != '' AND %s ILIKE '%%' || domain || '%%')
                       OR (domain = %s AND %s != '')
                    ORDER BY created_at DESC LIMIT 1
                """, (w_url, dom, dom))
                f_row = cursor.fetchone()
                if f_row:
                    audit_id = f_row["id"]

    # Retrieve audit data if present
    audit_data = None
    if audit_id:
        try:
            audit_data = get_audit(audit_id)
        except Exception as e:
            logger.error(f"Error retrieving audit {audit_id} for run {run_id}: {e}")

    return {
        "run_id": run_row["id"],
        "status": run_row["status"],
        "progress": {
            "done": run_row["progress_done"],
            "total": run_row["progress_total"]
        },
        "website_url": run_row.get("website_url"),
        "business": business,
        "profile": profile,
        "channels": channels,
        "results": results,
        "summary": summary,
        "audit_id": audit_id,
        "audit": audit_data,
        "error": run_row.get("error"),
        "created_at": run_row.get("created_at"),
        "completed_at": run_row.get("completed_at")
    }

def get_all_runs(limit: int = 50) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        with conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute("""
                SELECT 
                    r.id, r.business_json, r.profile_json, r.website_url, r.channels_json, r.prompts_json, r.status, r.summary_json, r.created_at,
                    COALESCE(a.scores_json, a_domain.scores_json) AS scores_json,
                    COALESCE(a.status, a_domain.status) AS audit_status
                FROM runs r 
                LEFT JOIN (
                    SELECT DISTINCT ON (run_id) run_id, scores_json, status 
                    FROM audits 
                    WHERE run_id IS NOT NULL AND scores_json IS NOT NULL
                    ORDER BY run_id, created_at DESC
                ) a ON r.id = a.run_id
                LEFT JOIN (
                    SELECT DISTINCT ON (domain) domain, scores_json, status 
                    FROM audits 
                    WHERE domain IS NOT NULL AND domain != '' AND scores_json IS NOT NULL
                    ORDER BY domain, created_at DESC
                ) a_domain ON (
                    (r.website_url IS NOT NULL AND r.website_url ILIKE '%%' || a_domain.domain || '%%')
                    OR (r.domain IS NOT NULL AND r.domain = a_domain.domain)
                )
                ORDER BY r.created_at DESC 
                LIMIT %s
            """, (limit,))
            rows = cursor.fetchall()
            
            runs = []
            for row in rows:
                biz = {}
                if row.get("business_json"):
                    try:
                        biz = json.loads(row["business_json"])
                    except Exception:
                        pass
                prof = {}
                if row.get("profile_json"):
                    try:
                        prof = json.loads(row["profile_json"])
                    except Exception:
                        pass
                channels = []
                if row.get("channels_json"):
                    try:
                        channels = json.loads(row["channels_json"])
                    except Exception:
                        pass
                prompts = []
                if row.get("prompts_json"):
                    try:
                        prompts = json.loads(row["prompts_json"])
                    except Exception:
                        pass
                summary = {}
                if row.get("summary_json"):
                    try:
                        summary = json.loads(row["summary_json"])
                    except Exception:
                        pass

                loc = prof.get("location") or {}
                b_name = prof.get("business_name") or biz.get("name") or "Unknown Business"
                b_type = prof.get("business_type") or biz.get("type") or "Business"
                b_city = loc.get("city") or biz.get("city") or "Unknown City"
                b_country = loc.get("country") or biz.get("country") or ""

                score = summary.get("overall_visibility_score", 0.0)

                audit_score = None
                if row.get("scores_json"):
                    try:
                        s_data = json.loads(row["scores_json"])
                        if isinstance(s_data, dict) and "overall" in s_data and s_data["overall"] is not None:
                            audit_score = round(s_data["overall"])
                    except Exception:
                        pass

                runs.append({
                    "run_id": row["id"],
                    "website_url": row.get("website_url"),
                    "business_name": b_name,
                    "business_type": b_type,
                    "business_city": b_city,
                    "business_country": b_country,
                    "channels": channels,
                    "total_prompts": len(prompts),
                    "overall_visibility_score": round(score, 1),
                    "status": row["status"],
                    "created_at": row["created_at"],
                    "audit_score": audit_score,
                    "audit_status": row.get("audit_status"),
                })
            return runs

def delete_run(run_id: str) -> bool:
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("DELETE FROM results WHERE run_id = %s", (run_id,))
            cursor.execute("DELETE FROM runs WHERE id = %s", (run_id,))
            conn.commit()
            return cursor.rowcount > 0

# --- Audit Operations ---

def create_audit(
    audit_id: str,
    mode: str,
    business: Dict[str, Any],
    website_url: Optional[str] = None,
    domain: Optional[str] = None,
    run_id: Optional[str] = None,
    parent_audit_id: Optional[str] = None
) -> str:
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("""
                INSERT INTO audits (
                    id, run_id, parent_audit_id, mode, website_url, domain,
                    business_json, status, stage, progress_done, progress_total,
                    current_url, created_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """, (
                audit_id, run_id, parent_audit_id, mode, website_url, domain,
                json.dumps(business), "queued", "discovering_pages", 0, 100,
                "", now_iso
            ))
            conn.commit()
    return audit_id

def update_audit_progress(
    audit_id: str,
    stage: str,
    progress_done: int,
    progress_total: int,
    current_url: str = ""
):
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("""
                UPDATE audits
                SET stage = %s, progress_done = %s, progress_total = %s, current_url = %s, status = 'running'
                WHERE id = %s
            """, (stage, progress_done, progress_total, current_url, audit_id))
            conn.commit()

def update_audit_status(
    audit_id: str,
    status: str,
    error: Optional[str] = None,
    scores: Optional[Dict[str, Any]] = None,
    pagespeed: Optional[Dict[str, Any]] = None,
    presence: Optional[Dict[str, Any]] = None
):
    completed_at = datetime.now(timezone.utc).isoformat() if status in ("done", "failed") else None
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("""
                UPDATE audits
                SET status = %s, error = %s, completed_at = %s,
                    scores_json = COALESCE(%s, scores_json),
                    pagespeed_json = COALESCE(%s, pagespeed_json),
                    presence_json = COALESCE(%s, presence_json)
                WHERE id = %s
            """, (
                status, error, completed_at,
                json.dumps(scores) if scores is not None else None,
                json.dumps(pagespeed) if pagespeed is not None else None,
                json.dumps(presence) if presence is not None else None,
                audit_id
            ))
            conn.commit()

def save_audit_pages(audit_id: str, pages: List[Dict[str, Any]]):
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("DELETE FROM audit_pages WHERE audit_id = %s", (audit_id,))
            for p in pages:
                cursor.execute("""
                    INSERT INTO audit_pages (
                        audit_id, url, status, title, word_count, issue_count,
                        facts_json, skipped_reason, created_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
                """, (
                    audit_id,
                    p.get("url", ""),
                    p.get("status"),
                    p.get("title", ""),
                    p.get("word_count", 0),
                    p.get("issue_count", 0),
                    json.dumps(p.get("facts", {})),
                    p.get("skipped_reason"),
                    now_iso
                ))
            conn.commit()

def save_audit_findings(audit_id: str, findings: List[Dict[str, Any]]):
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("DELETE FROM audit_findings WHERE audit_id = %s", (audit_id,))
            for f in findings:
                cursor.execute("""
                    INSERT INTO audit_findings (
                        audit_id, check_id, category, title, status, severity,
                        affects_json, effort, evidence, pages_json, data_json,
                        priority_score, created_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """, (
                    audit_id,
                    f.get("id") or f.get("check_id", ""),
                    f.get("category", ""),
                    f.get("title", ""),
                    f.get("status", "unknown"),
                    f.get("severity", "important"),
                    json.dumps(f.get("affects", ["google", "ai"])),
                    f.get("effort", "hour"),
                    f.get("evidence", ""),
                    json.dumps(f.get("pages", [])),
                    json.dumps(f.get("data", {})),
                    float(f.get("priority_score", 0.0)),
                    now_iso
                ))
            conn.commit()

def save_audit_gaps(audit_id: str, gaps: List[Dict[str, Any]]):
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("DELETE FROM audit_gaps WHERE audit_id = %s", (audit_id,))
            for g in gaps:
                cursor.execute("""
                    INSERT INTO audit_gaps (
                        audit_id, prompt, topic, coverage, best_page,
                        evidence, suggestion_json, created_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """, (
                    audit_id,
                    g.get("prompt", ""),
                    g.get("topic", ""),
                    g.get("coverage", "missing"),
                    g.get("best_page"),
                    g.get("evidence", ""),
                    json.dumps(g.get("suggestion", {})),
                    now_iso
                ))
            conn.commit()

def save_audit_advice(audit_id: str, advice: Dict[str, Any]):
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("DELETE FROM audit_advice WHERE audit_id = %s", (audit_id,))
            cursor.execute("""
                INSERT INTO audit_advice (
                    audit_id, summary, priorities_json, quick_wins_json,
                    notes_json, raw_json, created_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s)
            """, (
                audit_id,
                advice.get("summary", ""),
                json.dumps(advice.get("priorities", [])),
                json.dumps(advice.get("quick_wins", [])),
                json.dumps(advice.get("notes", [])),
                json.dumps(advice),
                now_iso
            ))
            conn.commit()

def get_audit(audit_id: str) -> Optional[Dict[str, Any]]:
    with get_connection() as conn:
        with conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute("SELECT * FROM audits WHERE id = %s", (audit_id,))
            row = cursor.fetchone()
            if not row:
                return None
            
            # Fetch findings
            cursor.execute("""
                SELECT check_id as id, category, title, status, severity, affects_json,
                       effort, evidence, pages_json, data_json, priority_score
                FROM audit_findings
                WHERE audit_id = %s
                ORDER BY priority_score DESC, id ASC
            """, (audit_id,))
            findings_rows = cursor.fetchall()
            findings = []
            for fr in findings_rows:
                findings.append({
                    "id": fr["id"],
                    "category": fr["category"],
                    "title": fr["title"],
                    "status": fr["status"],
                    "severity": fr["severity"],
                    "affects": json.loads(fr["affects_json"]) if fr.get("affects_json") else ["google", "ai"],
                    "effort": fr["effort"],
                    "evidence": fr["evidence"],
                    "pages": json.loads(fr["pages_json"]) if fr.get("pages_json") else [],
                    "data": json.loads(fr["data_json"]) if fr.get("data_json") else {},
                    "priority_score": fr["priority_score"]
                })

            # Fetch gaps
            cursor.execute("""
                SELECT prompt, topic, coverage, best_page, evidence, suggestion_json
                FROM audit_gaps
                WHERE audit_id = %s
                ORDER BY id ASC
            """, (audit_id,))
            gaps_rows = cursor.fetchall()
            gaps = []
            for gr in gaps_rows:
                gaps.append({
                    "prompt": gr["prompt"],
                    "topic": gr["topic"],
                    "coverage": gr["coverage"],
                    "best_page": gr["best_page"],
                    "evidence": gr["evidence"],
                    "suggestion": json.loads(gr["suggestion_json"]) if gr.get("suggestion_json") else {}
                })

            # Fetch advice
            cursor.execute("""
                SELECT summary, priorities_json, quick_wins_json, notes_json
                FROM audit_advice
                WHERE audit_id = %s
                ORDER BY id DESC LIMIT 1
            """, (audit_id,))
            adv_row = cursor.fetchone()
            advice = None
            if adv_row:
                advice = {
                    "summary": adv_row["summary"] or "",
                    "priorities": json.loads(adv_row["priorities_json"]) if adv_row.get("priorities_json") else [],
                    "quick_wins": json.loads(adv_row["quick_wins_json"]) if adv_row.get("quick_wins_json") else [],
                    "notes": json.loads(adv_row["notes_json"]) if adv_row.get("notes_json") else []
                }

            scores = json.loads(row["scores_json"]) if row.get("scores_json") else None
            pagespeed = json.loads(row["pagespeed_json"]) if row.get("pagespeed_json") else None
            presence = json.loads(row["presence_json"]) if row.get("presence_json") else None
            business = json.loads(row["business_json"]) if row.get("business_json") else {}

            return {
                "id": row["id"],
                "run_id": row.get("run_id"),
                "parent_audit_id": row.get("parent_audit_id"),
                "mode": row["mode"],
                "website_url": row.get("website_url"),
                "domain": row.get("domain"),
                "business": business,
                "status": row["status"],
                "stage": row.get("stage", "discovering_pages"),
                "progress": {
                    "done": row.get("progress_done", 0),
                    "total": row.get("progress_total", 100),
                    "current_url": row.get("current_url", "")
                },
                "scores": scores,
                "findings": findings,
                "gaps": gaps,
                "advice": advice,
                "pagespeed": pagespeed,
                "presence": presence,
                "error": row.get("error"),
                "created_at": row["created_at"],
                "completed_at": row.get("completed_at")
            }

def get_audit_pages(audit_id: str) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        with conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute("""
                SELECT url, status, title, word_count, issue_count, facts_json, skipped_reason, created_at
                FROM audit_pages
                WHERE audit_id = %s
                ORDER BY id ASC
            """, (audit_id,))
            rows = cursor.fetchall()
            pages = []
            for r in rows:
                pages.append({
                    "url": r["url"],
                    "status": r["status"],
                    "title": r["title"],
                    "word_count": r["word_count"],
                    "issue_count": r["issue_count"],
                    "facts": json.loads(r["facts_json"]) if r.get("facts_json") else {},
                    "skipped_reason": r.get("skipped_reason")
                })
            return pages

def get_audits_history(domain: Optional[str] = None, limit: int = 50) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        with conn.cursor(cursor_factory=RealDictCursor) as cursor:
            if domain:
                cursor.execute("""
                    SELECT id, run_id, parent_audit_id, mode, website_url, domain,
                           business_json, status, scores_json, created_at, completed_at
                    FROM audits
                    WHERE domain ILIKE %s
                    ORDER BY created_at DESC
                    LIMIT %s
                """, (f"%{domain}%", limit))
            else:
                cursor.execute("""
                    SELECT id, run_id, parent_audit_id, mode, website_url, domain,
                           business_json, status, scores_json, created_at, completed_at
                    FROM audits
                    ORDER BY created_at DESC
                    LIMIT %s
                """, (limit,))
            rows = cursor.fetchall()
            history = []
            for r in rows:
                biz = json.loads(r["business_json"]) if r.get("business_json") else {}
                scores = json.loads(r["scores_json"]) if r.get("scores_json") else {}
                overall_score = scores.get("overall") if isinstance(scores, dict) else None
                history.append({
                    "audit_id": r["id"],
                    "run_id": r.get("run_id"),
                    "parent_audit_id": r.get("parent_audit_id"),
                    "mode": r["mode"],
                    "website_url": r.get("website_url"),
                    "domain": r.get("domain"),
                    "business_name": biz.get("business_name") or biz.get("name") or "Business",
                    "status": r["status"],
                    "overall_score": overall_score,
                    "coverage": scores.get("coverage") if isinstance(scores, dict) else None,
                    "created_at": r["created_at"],
                    "completed_at": r.get("completed_at")
                })
            return history

def is_audit_running_for_domain(domain: str) -> bool:
    if not domain:
        return False
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("""
                SELECT 1 FROM audits
                WHERE domain = %s AND status IN ('queued', 'running')
                LIMIT 1
            """, (domain.strip().lower(),))
            return cursor.fetchone() is not None

def get_latest_completed_audit_for_domain(domain: str, exclude_id: Optional[str] = None) -> Optional[Dict[str, Any]]:
    if not domain:
        return None
    with get_connection() as conn:
        with conn.cursor(cursor_factory=RealDictCursor) as cursor:
            if exclude_id:
                cursor.execute("""
                    SELECT id, scores_json, created_at FROM audits
                    WHERE domain = %s AND status = 'done' AND id != %s
                    ORDER BY created_at DESC LIMIT 1
                """, (domain.strip().lower(), exclude_id))
            else:
                cursor.execute("""
                    SELECT id, scores_json, created_at FROM audits
                    WHERE domain = %s AND status = 'done'
                    ORDER BY created_at DESC LIMIT 1
                """, (domain.strip().lower(),))
            row = cursor.fetchone()
            if row:
                return {
                    "id": row["id"],
                    "scores": json.loads(row["scores_json"]) if row.get("scores_json") else {},
                    "created_at": row["created_at"]
                }
            return None

def get_latest_audit_for_run(run_id: str) -> Optional[Dict[str, Any]]:
    if not run_id:
        return None
    with get_connection() as conn:
        with conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute("""
                SELECT id, status, mode, scores_json, created_at, completed_at FROM audits
                WHERE run_id = %s
                ORDER BY created_at DESC LIMIT 1
            """, (run_id,))
            row = cursor.fetchone()
            if row:
                return dict(row)
            
            # Fallback: match by website URL / domain if this run lacked a direct audit link
            cursor.execute("SELECT website_url, domain FROM runs WHERE id = %s", (run_id,))
            r_row = cursor.fetchone()
            if r_row:
                w_url = r_row.get("website_url") or ""
                dom = r_row.get("domain") or ""
                cursor.execute("""
                    SELECT id, status, mode, scores_json, created_at, completed_at FROM audits
                    WHERE (domain IS NOT NULL AND domain != '' AND %s ILIKE '%%' || domain || '%%')
                       OR (domain = %s AND %s != '')
                    ORDER BY created_at DESC LIMIT 1
                """, (w_url, dom, dom))
                d_row = cursor.fetchone()
                if d_row:
                    return dict(d_row)
            return None
