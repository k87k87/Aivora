import os
from pathlib import Path
from dotenv import load_dotenv

# Load backend/.env if present
env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=env_path, override=True)

class Settings:
    _env_mtime: float = env_path.stat().st_mtime if env_path.exists() else 0.0

    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()
    GEMINI_FALLBACK_MODEL: str = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.5-flash-lite").strip()
    OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "").strip()
    OPENAI_MODEL: str = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "").strip()
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip()
    SERPER_API_KEY: str = os.getenv("SERPER_API_KEY", "").strip()
    TAVILY_API_KEY: str = os.getenv("TAVILY_API_KEY", "").strip()
    PAGESPEED_API_KEY: str = os.getenv("PAGESPEED_API_KEY", "").strip()
    FRONTEND_ORIGIN: str = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000").strip()
    CACHE_TTL_HOURS: int = int(os.getenv("CACHE_TTL_HOURS", "24"))
    DATABASE_URL: str = os.getenv("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/ai_visibility_pro")
    POSTGRES_HOST: str = os.getenv("POSTGRES_HOST", "localhost")
    POSTGRES_PORT: int = int(os.getenv("POSTGRES_PORT", "5432"))
    POSTGRES_USER: str = os.getenv("POSTGRES_USER", "postgres")
    POSTGRES_PASSWORD: str = os.getenv("POSTGRES_PASSWORD", "postgres")
    POSTGRES_DB: str = os.getenv("POSTGRES_DB", "ai_visibility_pro")

    @classmethod
    def reload_if_env_changed(cls) -> None:
        """Reload API keys from backend/.env whenever the file is modified on disk."""
        try:
            if not env_path.exists():
                return
            current_mtime = env_path.stat().st_mtime
            if current_mtime != cls._env_mtime:
                load_dotenv(dotenv_path=env_path, override=True)
                cls.GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
                cls.GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip()
                cls.GEMINI_FALLBACK_MODEL = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.5-flash-lite").strip()
                cls.OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
                cls.OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()
                cls.GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
                cls.GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip()
                cls.SERPER_API_KEY = os.getenv("SERPER_API_KEY", "").strip()
                cls.TAVILY_API_KEY = os.getenv("TAVILY_API_KEY", "").strip()
                cls.PAGESPEED_API_KEY = os.getenv("PAGESPEED_API_KEY", "").strip()
                cls._env_mtime = current_mtime
        except Exception:
            pass

    @classmethod
    def is_key_valid(cls, key: str) -> bool:
        """Check if an API key is non-empty and not a placeholder."""
        if not key:
            return False
        clean = key.lower().strip()
        placeholders = [
            "your_key_here", "your_gemini_key", "your_serper_key", 
            "your_tavily_key", "placeholder", "xxx", "none", "null"
        ]
        return clean not in placeholders and len(clean) > 8

    @classmethod
    def has_gemini(cls) -> bool:
        cls.reload_if_env_changed()
        return cls.is_key_valid(cls.GEMINI_API_KEY)

    @classmethod
    def has_openai(cls) -> bool:
        cls.reload_if_env_changed()
        return cls.is_key_valid(cls.OPENAI_API_KEY)

    @classmethod
    def has_groq(cls) -> bool:
        cls.reload_if_env_changed()
        return cls.is_key_valid(cls.GROQ_API_KEY)

    @classmethod
    def has_llm(cls) -> bool:
        return cls.has_gemini() or cls.has_openai() or cls.has_groq()

    @classmethod
    def has_serper(cls) -> bool:
        cls.reload_if_env_changed()
        return cls.is_key_valid(cls.SERPER_API_KEY)

    @classmethod
    def has_tavily(cls) -> bool:
        cls.reload_if_env_changed()
        return cls.is_key_valid(cls.TAVILY_API_KEY)

    @classmethod
    def has_pagespeed(cls) -> bool:
        return cls.is_key_valid(cls.PAGESPEED_API_KEY)

    @classmethod
    def get_channel_status(cls) -> dict[str, bool]:
        """
        Omnichannel status: Google Search, AI Search Proxy, ChatGPT, and Claude.
        """
        return {
            "google": True,
            "ai_proxy": True,
            "chatgpt": True,
            "claude": True,
        }

settings = Settings()
