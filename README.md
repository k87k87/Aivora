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

---

## 🔍 Website Audit & Improvement Plan (New Feature)

A comprehensive, evidence-grounded website crawler and digital presence auditor that diagnoses ranking blockers, evaluates Schema.org markup, measures Core Web Vitals, identifies content gaps, and outputs prioritized action plans with draft copy.

### 1. 56 Deterministic Code-Evaluated Checks
Code decides what is wrong; Gemini synthesizes, prioritizes, and drafts copy only for verified code facts:

- **Technical Foundation (15 checks)**: HTTPS enforcement, HTTP-to-HTTPS redirect, WWW consistency, 200 OK responses, broken internal links, broken external links, redirect chains, robots.txt presence, Googlebot access, XML sitemap presence, valid sitemap URLs, mobile viewport, JavaScript dependency detection, mixed content, custom 404 responses.
- **On-Page SEO (14 checks)**: Title tag presence, length (30-65 chars), uniqueness, meta description presence, length (70-160 chars), uniqueness, single H1, heading hierarchy, image missing alt text, thin content (<250 words), canonical URL validity, noindex presence, HTML `lang` attribute, Open Graph tags.
- **Local Signals & NAP (10 checks)**: Name/Address/Phone (NAP) visibility, NAP consistency across pages, city/area in Title/H1, city/area in body text, clickable tel links, Google Maps embed/link, opening hours, Google Business Profile link, reviews/testimonials, dedicated contact page. *(Automatically marked `not_applicable` for online-only businesses)*.
- **Structured Schema Data (5 checks)**: Schema.org JSON-LD presence, JSON syntax validity, business type alignment, required fields completion, FAQPage schema when FAQ content is present.
- **AI Search Readiness (8 checks)**: AI crawler access (GPTBot, ClaudeBot, PerplexityBot, Bytespider, Amazonbot, Applebot), key business info in readable HTML text (not PDFs/images), clear service/product offerings, detailed About-Us narrative, FAQ content, freshness/copyright signals, brand entity clarity on homepage, `llms.txt` presence.
- **Speed & Core Web Vitals (4 checks)**: Google Lighthouse Mobile performance score, Largest Contentful Paint (LCP), Cumulative Layout Shift (CLS), Total Blocking Time (TBT). *(Reports clean `unknown` status when free `PAGESPEED_API_KEY` is omitted)*.

### 2. Digital Presence Mode (No Website Required)
For local businesses without a dedicated website, the Presence Audit evaluates:
- Google Business Profile (GBP) verification, rating, and review count.
- Citations across 50+ local directories, social platforms, and review portals.
- Grounded draft copy generator: about-us narrative, service bullets, and starter customer FAQs with 1-click copy.

### 3. Search Query Gap Analysis
Cross-references queries where the business did not rank in the Top 10 or Top 50 against crawled page content, identifying missed topics and suggesting proposed section headings, outlines, and target keywords.

### 4. History, Re-Scans & Before/After Comparison
- `/audits`: Full historical list of website and presence audits with score rings and search.
- `/api/audits/{id}/rescan`: One-click re-scan linked to parent audit.
- `/api/audits/{id}/compare/{parent_id}`: Compares audits to show score deltas, fixed issues, and new regressions.

### 5. Audit API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/audits/meta` | Returns categories, severities, efforts, statuses, and crawl stages |
| `POST` | `/api/audits` | Dispatches background audit (`mode="website"` or `"presence"`) |
| `GET` | `/api/audits/{id}` | Fetches live audit status, scores, findings, gaps, and advice |
| `GET` | `/api/audits/{id}/pages` | Returns list of crawled pages with word counts and status |
| `POST` | `/api/audits/{id}/rescan` | Dispatches a new audit linked to the parent |
| `GET` | `/api/audits/{id}/compare/{other_id}` | Computes score deltas, fixed findings, and new regressions |
| `POST` | `/api/audits/{id}/advice/retry` | Re-triggers Gemini strategic advice generation |
| `GET` | `/api/audits` | Returns audit history list |
