# AI Visibility Checker

A complete, production-grade SaaS tool for analyzing how prominently any business appears on Google Search and AI Search engines across realistic customer queries worldwide.

---

## 🌟 Key Features

1. **AI-Powered Customer Search Generator**:
   - Generates 8–15 high-converting customer search prompts across 4 strategic categories:
     - **Generic**: Broad industry searches (e.g., *"Top 10 cafes in Ahmedabad"*, *"Best cafes near me"*)
     - **Location**: Specific neighborhood & city queries (e.g., *"Best cafe near Prahladnagar"*)
     - **Product**: Specialty & signature product queries (e.g., *"Best bournvita in Ahmedabad"*)
     - **Intent**: High-intent occasion searches (e.g., *"Best cafe for hangout and work in Ahmedabad"*)
   - **Strict SEO Guardrail**: Generated customer prompts **NEVER** contain the business name.

2. **Multi-Channel Visibility Scanning**:
   - **Google Search (`google`)**: Serper API parsing Google Local 3-Pack (Maps/Places) positions and organic search results.
   - **AI Search Proxy (`ai_proxy`)**: Free AI proxy synthesizing Tavily web retrieval snippets through Gemini to simulate Perplexity / SearchGPT recommendations.
   - **ChatGPT & Claude Adapters (`chatgpt`, `claude`)**: Disabled stubs ready for paid keys, clearly displayed with a *"Coming soon"* status.

3. **Intelligent Entity Matching Engine**:
   - Name normalization (strips punctuation and business stopwords like *cafe, restaurant, pvt, ltd*).
   - Exact brand and word-boundary matching.
   - RapidFuzz token-set & partial string similarity ($\ge 85\%$).
   - Website domain matching: compares target website domain against result URLs.

4. **Analytics & Competitor Discovery**:
   - Overall visibility score percentage.
   - Average rank when appearing.
   - Breakdown by channel and category.
   - Competitor frequency chart identifying rival brands that dominate your target keywords.
   - One-click CSV export with detailed audit logs.

5. **Modern Dark SaaS UI**:
   - Dark theme (`#070A12`) with animated aurora gradient mesh (Indigo `#6366F1`, Cyan `#22D3EE`, Emerald `#34D399`) and subtle grid overlay.
   - Glassmorphic panels, animated SVG score rings, pulsing radar scanning visualization, interactive filterable tables, and Recharts competitor bar charts.

---

## 📁 Monorepo Structure

```
ai-visibility/
├── backend/
│   ├── app/
│   │   ├── channels/          # Channel adapters (base, google_serper, ai_proxy, chatgpt_stub, claude_stub)
│   │   ├── routers/           # FastAPI routers (health, prompts, checks, runs)
│   │   ├── services/          # Gemini, Serper, Tavily, Matcher, Scoring
│   │   ├── config.py          # Environment settings & channel detection
│   │   ├── db.py              # SQLite storage (runs, results, cache)
│   │   ├── models.py          # Pydantic v2 schemas
│   │   └── main.py            # FastAPI entry point, CORS, routers
│   ├── .env.example           # Backend environment template
│   ├── requirements.txt       # Python dependencies
│   └── README.md
├── frontend/
│   ├── src/
│   │   ├── app/               # Next.js App Router (page.tsx stepper, history/page.tsx)
│   │   ├── components/        # UI components (Header, ScoreRing, Steps 1-4, CompetitorChart)
│   │   ├── hooks/             # useCheckPolling hook
│   │   └── lib/               # Typed API client & interfaces
│   ├── .env.example           # Frontend environment template
│   └── package.json
└── README.md
```

---

## 🚀 Quickstart & Setup

### 1. Prerequisites
- **Python 3.11+**
- **Node.js 18+** & **npm**

### 2. Backend Setup

```bash
# Navigate to backend
cd backend

# Create & activate virtual environment
python -m venv .venv

# Windows:
.venv\Scripts\activate
# Linux/macOS:
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Configure environment
cp .env.example .env
# Edit .env with your keys:
# GEMINI_API_KEY=your_key_here
# SERPER_API_KEY=your_key_here
# TAVILY_API_KEY=your_key_here

# Run backend server
uvicorn app.main:app --reload --port 8000
```
- API Docs: [http://localhost:8000/docs](http://localhost:8000/docs)
- Health Check: [http://localhost:8000/api/health](http://localhost:8000/api/health)

### 3. Frontend Setup

```bash
# Navigate to frontend in a new terminal
cd frontend

# Install dependencies
npm install

# Configure environment
cp .env.example .env.local

# Run Next.js development server
npm run dev
```
- Frontend Web App: [http://localhost:3000](http://localhost:3000)

---

## 🔒 Security & Privacy

- All API keys reside strictly in `backend/.env`.
- No API keys are exposed to the browser or bundled in frontend client scripts.
- Keys are never logged in debug transcripts.
- Graceful degradation: If API keys are missing or free quota is reached, high-fidelity location-aware simulations run automatically so you can test the application end-to-end without disruption.

---

## 📊 API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Channel readiness status (Google, AI Search, ChatGPT, Claude) |
| `POST` | `/api/prompts/generate` | Generates 8–15 customer search queries without the business name |
| `POST` | `/api/checks/run` | Starts an asynchronous background visibility scan |
| `GET` | `/api/checks/{run_id}` | Polls live scan progress, results, and computed scoring |
| `GET` | `/api/runs` | Fetches historical visibility scan runs |
| `GET` | `/api/runs/{run_id}/export.csv` | Downloads complete CSV audit report |
