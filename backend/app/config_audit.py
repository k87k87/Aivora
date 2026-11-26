import os
from pathlib import Path
from typing import Dict, Any, List
from dotenv import load_dotenv

# Load backend/.env if present
env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=env_path, override=True)

class AuditConfig:
    # Crawler Limits & Concurrency
    MAX_PAGES: int = int(os.getenv("AUDIT_MAX_PAGES", "50"))
    MAX_LINK_CHECKS: int = int(os.getenv("AUDIT_MAX_LINK_CHECKS", "60"))
    CONCURRENCY: int = int(os.getenv("AUDIT_CONCURRENCY", "6"))
    TIMEOUT_SECONDS: int = int(os.getenv("AUDIT_TIMEOUT_SECONDS", "180"))
    CRAWL_CACHE_HOURS: int = int(os.getenv("AUDIT_CRAWL_CACHE_HOURS", "6"))
    
    # PageSpeed API
    PAGESPEED_API_KEY: str = os.getenv("PAGESPEED_API_KEY", "").strip()

    # Severity Weights for priority calculation and category scoring
    SEVERITY_WEIGHTS: Dict[str, float] = {
        "critical": float(os.getenv("SEVERITY_WEIGHT_CRITICAL", "3.0")),
        "important": float(os.getenv("SEVERITY_WEIGHT_IMPORTANT", "2.0")),
        "nice": float(os.getenv("SEVERITY_WEIGHT_NICE", "1.0")),
    }

    # Category Weights for overall score aggregation
    CATEGORY_WEIGHTS: Dict[str, float] = {
        "technical": float(os.getenv("CAT_WEIGHT_TECHNICAL", "0.25")),
        "onpage": float(os.getenv("CAT_WEIGHT_ONPAGE", "0.25")),
        "local": float(os.getenv("CAT_WEIGHT_LOCAL", "0.20")),
        "structured": float(os.getenv("CAT_WEIGHT_STRUCTURED", "0.15")),
        "ai_readiness": float(os.getenv("CAT_WEIGHT_AI_READINESS", "0.15")),
    }

    # On-Page & Content Thresholds
    TITLE_MIN_CHARS: int = int(os.getenv("TITLE_MIN_CHARS", "30"))
    TITLE_MAX_CHARS: int = int(os.getenv("TITLE_MAX_CHARS", "65"))
    META_DESC_MIN_CHARS: int = int(os.getenv("META_DESC_MIN_CHARS", "70"))
    META_DESC_MAX_CHARS: int = int(os.getenv("META_DESC_MAX_CHARS", "160"))
    THIN_CONTENT_WORDS: int = int(os.getenv("THIN_CONTENT_WORDS", "250"))
    SLOW_PAGE_RESPONSE_MS: int = int(os.getenv("SLOW_PAGE_RESPONSE_MS", "2500"))

    # Config File Paths
    CONFIG_DIR: Path = Path(__file__).resolve().parent.parent / "config"
    AI_CRAWLERS_FILE: Path = CONFIG_DIR / "ai_crawlers.json"
    DIRECTORY_DOMAINS_FILE: Path = CONFIG_DIR / "directory_domains.json"

    @classmethod
    def has_pagespeed(cls) -> bool:
        k = cls.PAGESPEED_API_KEY
        return bool(k and len(k) > 10 and not k.startswith("your_"))

audit_config = AuditConfig()
