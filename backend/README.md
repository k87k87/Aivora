# AI Visibility Checker - Backend

FastAPI backend for analyzing business visibility across Google Search (Serper) and AI Search (Tavily + Gemini).

## Features
- **Intelligent Prompt Generator**: Generates 8-15 high-converting customer search prompts across 4 categories (`generic`, `location`, `product`, `intent`) that real customers type. Business name is strictly omitted.
- **Search Channels**:
  - `google`: Google Serper API with Local Pack (Places) & Organic rankings.
  - `ai_proxy`: Free AI Search proxy combining Tavily web results + Gemini synthesis.
  - `chatgpt` & `claude`: Disabled stubs (ready for paid keys).
- **Matching Engine**: Multi-stage matcher with normalization, exact/substring brand match, RapidFuzz token-set similarity (>= 85%), and website domain matching.
- **Database & Cache**: SQLite with WAL mode and configurable TTL (`CACHE_TTL_HOURS=24`) to minimize API usage on free tiers.
- **Background Tasks**: Non-blocking asynchronous scan engine with live progress updates.
- **CSV Export**: Full downloadable CSV report with ranks, competitors, and match confidence.

## Setup & Run

```bash
cd backend
python -m venv .venv

# Activate virtual environment
# Windows:
.venv\Scripts\activate
# Linux/macOS:
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Configure environment variables
cp .env.example .env
# Edit .env with your real API keys (GEMINI_API_KEY, SERPER_API_KEY, TAVILY_API_KEY)

# Start development server
uvicorn app.main:app --reload --port 8000
```

API docs will be available at: http://localhost:8000/docs
Health check: http://localhost:8000/api/health
