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
            conn.commit()
            logger.info("PostgreSQL database and tables initialized.")

# --- Cache Operations ---

def make_cache_key(channel: str, prompt: str, location: str) -> str:
    norm = f"{channel.strip().lower()}:{prompt.strip().lower()}:{location.strip().lower()}"
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()

def get_cache(channel: str, prompt: str, location: str) -> Optional[Dict[str, Any]]:
    key = make_cache_key(channel, prompt, location)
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

def set_cache(channel: str, prompt: str, location: str, data: Dict[str, Any], ttl_hours: int = 24):
    key = make_cache_key(channel, prompt, location)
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

def create_run(run_id: str, business: Dict[str, Any], channels: List[str], prompts: List[Dict[str, Any]], total: int):
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("""
                INSERT INTO runs (id, business_json, channels_json, prompts_json, status, progress_done, progress_total, created_at)
                VALUES (%s, %s, %s, %s, 'queued', 0, %s, %s)
            """, (run_id, json.dumps(business), json.dumps(channels), json.dumps(prompts), total, now_iso))
            conn.commit()

def update_run_progress(run_id: str, done: int, status: str = "running", error: Optional[str] = None):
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
                    competitors_detail_json, error, created_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """, (
                run_id,
                result_dict.get("prompt", ""),
                result_dict.get("category", "generic"),
                result_dict.get("channel", ""),
                1 if result_dict.get("found") else 0,
                result_dict.get("rank"),
                result_dict.get("rank_type"),
                result_dict.get("source_url"),
                result_dict.get("matched_name"),
                result_dict.get("match_score"),
                json.dumps(result_dict.get("competitors", [])),
                json.dumps(result_dict.get("competitors_detail", [])),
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
                if r["competitors_json"]:
                    try:
                        competitors = json.loads(r["competitors_json"])
                    except Exception:
                        competitors = []
                
                competitors_detail = []
                if r["competitors_detail_json"]:
                    try:
                        competitors_detail = json.loads(r["competitors_detail_json"])
                    except Exception:
                        competitors_detail = []
                
                results.append({
                    "prompt": r["prompt"],
                    "category": r["category"],
                    "channel": r["channel"],
                    "found": bool(r["found"]),
                    "rank": r["rank"],
                    "rank_type": r["rank_type"],
                    "source_url": r["source_url"],
                    "matched_name": r["matched_name"],
                    "match_score": r["match_score"],
                    "competitors": competitors,
                    "competitors_detail": competitors_detail,
                    "error": r["error"]
                })
                
            summary = None
            if run_row["summary_json"]:
                try:
                    summary = json.loads(run_row["summary_json"])
                except Exception:
                    summary = None

            business = {}
            if run_row["business_json"]:
                try:
                    business = json.loads(run_row["business_json"])
                except Exception:
                    business = {}

            channels = []
            if run_row["channels_json"]:
                try:
                    channels = json.loads(run_row["channels_json"])
                except Exception:
                    channels = []

            return {
                "run_id": run_row["id"],
                "status": run_row["status"],
                "progress": {
                    "done": run_row["progress_done"],
                    "total": run_row["progress_total"]
                },
                "business": business,
                "channels": channels,
                "results": results,
                "summary": summary,
                "error": run_row["error"],
                "created_at": run_row["created_at"],
                "completed_at": run_row["completed_at"]
            }

def get_all_runs(limit: int = 50) -> List[Dict[str, Any]]:
    with get_connection() as conn:
        with conn.cursor(cursor_factory=RealDictCursor) as cursor:
            cursor.execute("""
                SELECT id, business_json, channels_json, prompts_json, status, summary_json, created_at 
                FROM runs 
                ORDER BY created_at DESC 
                LIMIT %s
            """, (limit,))
            rows = cursor.fetchall()
            
            runs = []
            for row in rows:
                biz = {}
                if row["business_json"]:
                    try:
                        biz = json.loads(row["business_json"])
                    except Exception:
                        pass
                channels = []
                if row["channels_json"]:
                    try:
                        channels = json.loads(row["channels_json"])
                    except Exception:
                        pass
                prompts = []
                if row["prompts_json"]:
                    try:
                        prompts = json.loads(row["prompts_json"])
                    except Exception:
                        pass
                summary = {}
                if row["summary_json"]:
                    try:
                        summary = json.loads(row["summary_json"])
                    except Exception:
                        pass

                score = summary.get("overall_visibility_score", 0.0)
                runs.append({
                    "run_id": row["id"],
                    "business_name": biz.get("name", "Unknown Business"),
                    "business_type": biz.get("type", "Business"),
                    "business_city": biz.get("city", "Unknown City"),
                    "business_country": biz.get("country", ""),
                    "channels": channels,
                    "total_prompts": len(prompts),
                    "overall_visibility_score": round(score, 1),
                    "status": row["status"],
                    "created_at": row["created_at"]
                })
            return runs

def delete_run(run_id: str) -> bool:
    with get_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute("DELETE FROM results WHERE run_id = %s", (run_id,))
            cursor.execute("DELETE FROM runs WHERE id = %s", (run_id,))
            conn.commit()
            return cursor.rowcount > 0
