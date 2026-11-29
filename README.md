<div align="center">

# 🌾 FieldSync India

### **AI-Powered Agri-Intelligence Mapping India's Ancestral Seeds to Climate-Stressed Regions**

[![Next.js](https://img.shields.io/badge/Next.js-14-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=for-the-badge&logo=fastapi)](https://fastapi.tiangolo.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=for-the-badge&logo=supabase)](https://supabase.com/)
[![Leaflet](https://img.shields.io/badge/Leaflet-Geospatial-199900?style=for-the-badge&logo=leaflet)](https://leafletjs.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=for-the-badge)](./LICENSE)

**Problem Statement ID:** `1803` (ESTS 2 Hackathon)

*Connecting climate-stressed Indian districts with evidence-verified traditional landraces, intercrop playbooks, and seed-bank provenance — built on a strict **zero-hallucination, zero-mock-data** architecture.*

[What Makes It Unique](#-what-makes-fieldsync-unique) •
[Architecture](#-architecture) •
[Core Modules](#-core-modules) •
[Recommendation & Honesty Engine](#-recommendation--data-honesty-engine) •
[Quick Start](#-quick-start) •
[API Reference](#-api-reference)

</div>

---

## ✨ What Makes FieldSync Unique

Most agri-tech dashboards either show static charts or hallucinate advice when data is missing. **FieldSync is engineered around scientific honesty and field-ready workflows:**

1. **An AI Engine That Knows When to Abstain (`insufficient_evidence`)**
   Instead of forcing weak matches, the scoring engine enforces hard agro-ecological gates (e.g., *a wheat variety cannot match a rice-only district*) and a `55/100` evidence threshold. If a region lacks documented proof, FieldSync explicitly **abstains**, explains why, and lists near-miss candidates separately as research context.
2. **Draw-Your-Own-Farm Polygon Area Search (`/area-search`)**
   Built with pure Leaflet + custom ray-casting point-in-polygon math (no heavy draw plugins). Trace any river basin, district cluster, or farm boundary on the map, double-click (or click the first vertex) to close, and immediately get climate stress breakdowns, nearby seed banks, matched variety counts, and pre-filled deep links to recommendations and intercropping.
3. **Pure-Canvas Additive Stress Heatmap (`/map`)**
   Toggle between individual region markers and a custom **HTML5 Canvas heatmap layer** using `lighter` additive compositing — rendering overlapping drought, flood, salinity, heat, and cold vulnerability scores as vibrant, zoom-responsive heat zones without external heatmap dependencies.
4. **4-Step Traditional Intercrop Variety Planner (`/intercrop`)**
   Specify your land-share ratio (`1:1` to `4:1` or custom `50–90%` slider) and local area (with live conversion across **hectares, acres, sq. meters, and bigha**). FieldSync pairs compatible traditional main + companion crops, renders a **visual row-strip field diagram**, estimates **blended cultivation cost (₹/ha)**, and reveals **expandable, crop-specific cultivation playbooks** (land prep, seed treatment, sowing, nutrient management, irrigation, and harvest) tailored to your climate stress.
5. **114 Years of Local IMD Climate Intelligence**
   Joins bundled IMD district rainfall normals and 1901–2015 subdivision time series locally — computing monsoon share, decadal rainfall trends, driest years, and an SPI-12-style standardized annual rainfall anomaly — while handling post-2014 administrative splits (such as dual-indexing **Telangana** districts from historical Andhra Pradesh normals).
6. **Germplasm Provenance Guardrails (`Traditional` vs. `Released`)**
   Separates indigenous farmer landraces from institutional released cultivars server-side so commercial releases are never mislabeled as heirloom landraces.

---

## 🏗 Architecture

```mermaid
flowchart LR
    U["Farmer / Researcher / Seed Bank<br/>(Browser)"] --> FE["Frontend: Next.js 14<br/>Leaflet Maps • Canvas Heatmap • Recharts"]
    FE -->|REST & SSE Streams| BE["Backend: FastAPI<br/>Scoring • Intercrop • IMD Climate • RAG"]
    BE -->|PostgREST / SQL| DB[("Supabase<br/>PostgreSQL")]
    BE -.->|Local Joins| IMD[("IMD Normals &<br/>1901–2015 Series")]
    BE -.->|SSE Fallback Routing| LLM["OpenRouter / Google Gemini"]
```

### Repository Layout

```text
FIELDSYNC/
├── backend/
│   ├── main.py                    # FastAPI app, Pydantic schemas & REST/SSE endpoints
│   ├── recommendation_engine.py   # 100-point scoring model, agro-fit gates & abstention
│   ├── intercrop.py               # Land-ratio planner, row layouts & 16 crop playbooks
│   ├── climate_intelligence.py    # IMD normals, 1901–2015 trends, Telangana & state aliases
│   ├── cultivation_costs.py       # Per-hectare & blended intercrop cost estimator (INR)
│   ├── evidence.py                # Verified / Reported / Inferred / Unknown trust grading
│   ├── gap_analysis.py            # 7-category Biodiversity Gap Radar
│   ├── conservation.py            # Seed-bank priority queues (conserve/multiply/prioritize)
│   ├── assistant.py               # Retrieval-grounded RAG chat (OpenRouter & Gemini)
│   └── tests/                     # Pytest suite (determinism, intercrop, gaps, RAG)
├── frontend/
│   └── src/
│       ├── app/
│       │   ├── page.tsx           # Product-led landing page with live platform stats
│       │   ├── area-search/       # Interactive polygon drawing & regional insights
│       │   ├── map/               # Climate stress map with toggleable canvas heatmap
│       │   ├── intercrop/         # 4-step intercrop planner + expandable crop guides
│       │   ├── recommend/         # Ranked recommendations + parsed score breakdown chips
│       │   ├── insights/          # MSP history, area trends, IPCC projections & survival
│       │   ├── varieties/         # Filterable traditional vs. released seed catalogue
│       │   ├── gaps/ & report/    # Biodiversity Gap Radar & 9-section PDF/CSV reports
│       │   ├── seed-banks/        # Conservation institution locator & priority queues
│       │   └── assistant/         # Ask FieldSync streaming RAG chat
│       └── components/            # MapComponent, PolygonDrawMap, DistrictSelect, etc.
├── supabase/                      # PostgreSQL schema, seed data & classification migration
└── docker-compose.yml             # One-command full-stack container setup
```

---

## 🧭 Core Modules

| Module | Route | Highlights |
| :--- | :--- | :--- |
| **Variety Explorer** | `/varieties` | Filter by crop, stress tolerance, season, soil, state, and germplasm class (`Traditional` / `Released`). |
| **Climate Stress Map** | `/map` | District stress zones, seed bank overlays, documentation-priority flags, and a **Heatmap switch** (`ON`/`OFF`). |
| **Polygon Area Search** | `/area-search` | Draw custom polygons to inspect enclosed stress profiles, seed banks, matched varieties, and action links. |
| **AI Recommendations** | `/recommend` | Location or GPS-based matching with circular suitability gauges, **parsed score chips**, and Evidence & Trust cards. |
| **Intercrop Planner** | `/intercrop` | Land-share ratio calculator, traditional mix pairs, ₹/ha cost breakdown, row-strip diagram, and crop-specific steps. |
| **Crop Insights** | `/insights` | 10-year CACP MSP prices, ICAR area trajectories, IPCC AR6 stress projections, resilience radar, and survival risk. |
| **Biodiversity Gap Radar** | `/gaps` | Tracks 7 documentation gap categories across crops, states, and stress types without conflating sparse data with absence. |
| **Actionable Reports** | `/report` | 9-section regional dossier (climate, soil, shortlist, evidence, gaps, next steps) exportable via **CSV** or **Print/PDF**. |
| **Ask FieldSync** | `/assistant` | Streaming SSE RAG assistant grounded in FieldSync's catalogue + Voiceflow conversational widget integration. |

---

## 🎯 Recommendation & Data Honesty Engine

### 100-Point Scoring Breakdown (`backend/recommendation_engine.py`)

| Criterion | Max Weight | What It Evaluates |
| :--- | :---: | :--- |
| **Primary Stress Tolerance** | `30` | Documented tolerance (1–5) for the district's primary climate hazard |
| **Regional Crop Suitability** | `25` | Whether the crop belongs to the district's real cropping system |
| **Soil Compatibility** | `13` | Match between variety soil preference and regional dominant soil |
| **Secondary Stress Bonus** | `12` | Resilience against secondary regional hazards (e.g. heat + drought) |
| **Evidence Quality** | `10` | Cited research sources and declared data confidence level |
| **Season Fit** | `5` | Alignment with Kharif / Rabi / Zaid / Year-round cultivation |
| **Origin / Agro-Zone Adaptation** | `5` | Provenance match with the target state or agro-climatic zone |

### Non-Negotiable Data Honesty Rules
- **No fabricated fallbacks:** If the API is unreachable, pages render explicit error states instead of placeholder records.
- **Evidence-first trust cards:** Every trait is graded `Verified`, `Reported`, `Inferred`, or `Unknown` with explicit limitations.
- **Uninterpolated climate joins:** Districts lacking an IMD normal return `"unavailable"` rather than guessing from neighbors.
- **Transparent national context:** Homepage gene-bank totals (e.g., `100,000+` landraces from the PS 1803 brief) are clearly separated from live `/api/stats` platform counts.

---

## 🛠 Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 14 (App Router), React 18, TypeScript 5, Tailwind CSS 3.4, Lucide Icons, Framer Motion |
| **Geospatial & Charts** | Leaflet 1.9, HTML5 Canvas (Heatmap), Custom Ray-Casting Polygon Draw, Recharts 2.12 |
| **Backend** | Python 3.11+, FastAPI 0.115, Uvicorn, Pydantic v2, HTTPX |
| **Database** | Supabase (PostgreSQL + PostgREST) |
| **AI / Assistant** | OpenRouter (multi-model fallback routing) / Google Gemini + Voiceflow Web Widget |

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** `>= 20` and `npm`
- **Python** `>= 3.11` and `pip`
- A free **[Supabase](https://supabase.com)** project *(or Docker Compose for containerized dev)*

### 1. Initialize Supabase
1. Create a project in [Supabase](https://supabase.com) and open the **SQL Editor**.
2. Run [`supabase/schema.sql`](./supabase/schema.sql) and [`supabase/seed_data.sql`](./supabase/seed_data.sql).
3. *(If upgrading an existing DB)* Run [`supabase/migrations/20261128_variety_classification.sql`](./supabase/migrations/20261128_variety_classification.sql) to authoritatively separate `Released Cultivar` vs. `Landrace`.

### 2. Configure Environment Variables

```bash
cp .env.example .env
```

Root `.env` / `frontend/.env.local`:
```env
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_API_URL=http://localhost:8000
CORS_ORIGINS=http://localhost:3000
```

Optional AI assistant credentials in `backend/.env` (see [`backend/.env.example`](./backend/.env.example)):
```env
ASSISTANT_PROVIDER=openrouter
OPENROUTER_API_KEY=your-openrouter-api-key
OPENROUTER_MODELS=nvidia/nemotron-3.5-lightning:free,google/gemma-4-26b-a4b-it:free
```
*(Or set `ASSISTANT_PROVIDER=google` with `GOOGLE_API_KEY`.)*

### 3. Run Locally

**Backend (FastAPI):**
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

**Frontend (Next.js):**
```bash
cd frontend
npm install
npm run dev
```

Open **`http://localhost:3000`** (and Swagger API docs at **`http://localhost:8000/docs`**).

### Alternative: Docker Compose
```bash
docker compose up --build
```

---

## 📡 API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health & Supabase connectivity |
| `GET` | `/api/varieties` | Search & filter varieties (`crop_type`, `stress_type`, `variety_class`, `state`, `season`, `soil_type`) |
| `GET` | `/api/varieties/{id}` | Full variety profile, stress tolerances, classification & citations |
| `GET` | `/api/districts?state=...` | District list for a state (supports Telangana & state aliases) |
| `GET` | `/api/recommend` | Ranked recommendations with `status`, `abstain_reason`, `climate_profile` & `evidence_card` |
| `GET` | `/api/intercrop/plan` | Ranked traditional intercrop mixes, row layouts, blended cost & crop-specific steps |
| `GET` | `/api/map-data` | GeoJSON for climate-stressed regions and seed banks |
| `GET` | `/api/gaps` | 7-category Biodiversity Gap Radar scoped by region, crop, or stress |
| `GET` | `/api/report` | 9-section regional report payload for PDF/CSV export |
| `GET` | `/api/conservation/priority` | Seed-bank action queues (`conserve`, `multiply`, `prioritize`) |
| `GET` | `/api/assistant/status` | RAG assistant readiness, provider, model & corpus stats |
| `POST` | `/api/assistant/chat` | Streaming SSE RAG chat (`meta` → `answer` → `done`) |

---

## 🧪 Running Tests

```bash
cd backend
pip install pytest
python -m pytest tests -v
```

Tests cover recommendation scoring determinism, agro-fit gating, abstention thresholds, germplasm classification, IMD climate intelligence joins, intercrop layouts & cost blending, gap analysis scoping, conservation queues, and SSE assistant streaming.

---

## 📄 License

Licensed under the **MIT License** — see [`LICENSE`](./LICENSE) for details.
