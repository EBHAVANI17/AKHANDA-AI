# Akhanda AI — Food Intelligence & Label Scanner

> **Understand packaged food packaging. Verify what's extracted. Explain every chemical, origin, shelf-life, and diet impact — with multilingual voice.**

Built for the **Sarvam AI Hackathon (Dec 28–29, 2026)** for health-conscious individuals, skin/acne-sensitive users, hormonal/PCOS management, and gut/preservative-sensitive consumers — across any Indian packaged food from ₹1 snacks to premium imports.

---

## Why This Matters (Hero Real-World Finding: `AKH006`)

Barcode-only apps rely on crowdsourced databases like Open Food Facts (OFF), which frequently have **incomplete Indian records**:

- **Product:** `AKH006` — **Unibic Swaadesi Bakerywala Kaju Biskut** (front label claims **"NO PALM OIL · NO MAIDA"**)
- **OFF Barcode Only:** `ingredients_len = 0` → returned a **false-safe `95 / safe`**, hiding all 6 additives (including **3 synthetic azo dyes: `INS 102`, `INS 110`, `INS 124`**) and **`19.72 g` added sugar / 100g**
- **With Akhanda AI Auto-Fallback (`Sarvam Vision doc_ai.parse` + Rule Engine `v2.3.0` + `sarvam-105b`):** Caught **6/6 additives live in `7.8 s`**, dropping the score to **`25 / avoid_regularly`**

---

## Verified Live Evaluation Results (Dec 28, 2026)

### End-to-End Live Benchmark (`n = 6` Verified Real Indian Packs)
Command: `cd backend && .\.venv\Scripts\python.exe eval\evaluate.py --dataset eval\real_packs_eval.json --output eval_results.json`

| Metric | Before Auto-Fallback | After Auto-Fallback (`OFF` → `Sarvam Vision`) | Delta |
| --- | --- | --- | --- |
| Classification Accuracy | `0.833` (`5/6`) | **`1.000` (`6/6`)** | **`+0.167`** |
| Classification Precision | `1.000` | **`1.000`** | — |
| Classification Recall | `0.750` | **`1.000`** | **`+0.250`** |
| Classification F1 Score | `0.857` | **`1.000`** | **`+0.143`** |
| Additive Precision | `0.476` | **`0.771`** | **`+0.295`** |
| Additive Recall | `0.543` | **`0.771`** | **`+0.228`** |

*Sample note: `n = 6` real photographed retail packs (`AKH001`–`AKH004`, `AKH006`, `AKH007`; `AKH005` partial; synthetic mockup `SYN001` quarantined separately). Expand toward 20–30+ packs for broader generalization.*

### 50-Product Indian Open Food Facts Rule Benchmark
- `rule_engine v2.0.0` → **`v2.3.0`**: rule warnings caught jumped **`147` → `196` (+33%)**, average baseline score shifted **`59.46` → `47.62`**, nutrition completeness **`91.43%`**.
- Most common detected additives across the 50-pack sample include `INS 330` (18), `INS 500` (12), `INS 150c/150d` (9), `INS 503` (9), `INS 322` (8).

### Live Sarvam AI Pipeline Verification (`AKH006`)
- **`doc_ai.parse` Vision OCR (async polling + blocks):** Extracted `Swaadesi Bakerywala Kaju Biskut`, `Bengaluru, Karnataka, India`, MFG `08/10/2026`, EXP `07/04/2027`, FSSAI `11222999000012`, `5` segments (`10,370` chars) in `7.6 s`.
- **`sarvam-105b` Structured Risk Report (`json_mode`):** Complete JSON report in `4.5 s` (`reasoning_effort="low"`, `response_format={"type": "json_object"}`).
- **`bulbul:v4-flash` Multilingual TTS:** `225,836` WAV bytes in `0.83 s` (verified speakers: `en-IN` → `aparna_en_edtech`, `hi-IN` → `kavya_hi_conversational`, `te-IN` → `kavitha_te_narration`).

---

## Key Features

- **Dual-Path Scanning:** Barcode lookup (Open Food Facts v2) + live camera scanner + back-label photo upload (`Sarvam Vision doc_ai.parse`) with **incomplete-OFF warning banner**.
- **Origin Area, FSSAI Region & Shelf-Life:** Decodes 14-digit Indian FSSAI prefixes (e.g., Central License vs. Karnataka `112...`, reg. year) and computes days remaining / `fresh` / `expiring_soon` / `expired` from printed MFG/EXP dates.
- **Diet-Focused Balanced Report:** Shows *How it helps*, *Diet Pros*, *Diet Cons*, macro breakdown, skin/hormonal & gut-microbiome associations, and company pros/cons — grounded in deterministic FSSAI/WHO thresholds and Evidence KB citations.
- **Plain-English Chemical / INS Decoder (`v2.3.0`, 28 additives):** Explains each code's **functional role**, **why manufacturers add it (how it's useful in food)**, and **how it affects the body** (handles parenthetical codes like `(508, 635)`, named aliases like `Citric Acid` / `Steviol Glycosides`, and sensitivity synonyms like `palm oil` ↔ `palmolein`).
- **Vision AI Studio & OCR Correction:** Bounding-box label region inspection + human-in-the-loop editing (including origin area, MFG, and expiry dates) with live re-analysis.
- **Multilingual Voice & Follow-Up Q&A:** Listen to reports or ask voice/text follow-up questions in English and all 22 scheduled Indian languages. Every language has text and voice. Bulbul officially speaks 11; the other 12 are read by its closest voice, so the accent may differ.
- **Product Review & Flag-Label Loop:** Star ratings, *Accurate / Needs Fix* votes, *Flag wrong/missing label data* checkbox, and comments persisted to SQLite & surfaced in `/admin`.
- **Admin Console & Evaluation Harness:** KPI overview, dataset benchmark stats, front/back product photo collector, Eval JSON export, and `--offline` / live `evaluate.py`.
- **Cloud & Enterprise DB Foundation (Optional):**
  - **Neon Lakebase Postgres (`PG 18.7`)** connected + `akhanda_live_scans` table + **Neon Realtime** live scan feed + **Neon Auth** Next.js 15 proxy (`/api/neon-auth/[...path]`). *(Neon AI Gateway is wired as an optional provider; requires prepaid credits before calling models.)*
  - **PostgreSQL 16 + pgvector V2.4.6 SQL (`backend/db/migrations/0001`–`0007`)** with `FORCE RLS`, immutable revisions, 3-party separation of duties, event/nonce replay fencing, acyclic evidence graph, and contiguous tombstone hash chain — **verified live via `verify_invariants.sql`**.

---

## Architecture

```mermaid
flowchart LR
    U[Next.js 15 App<br/>/, /login, /app, /admin] --> API[FastAPI Backend]
    API --> OFF[Open Food Facts v2]
    API --> SV[Sarvam Vision<br/>doc_ai.parse]
    OFF --> RE[Deterministic Rule Engine v2.3.0<br/>FSSAI / WHO / INS + Origin + Dates]
    SV --> RE
    RE --> LLM[Multi-LLM Router<br/>sarvam-105b / Groq / OpenRouter / Ollama]
    LLM --> TTS[Sarvam Bulbul v4 Flash<br/>en-IN / hi-IN / te-IN]
    API --> DB[(SQLite Alpha<br/>+ Neon Postgres / Realtime)]
```

---

## 2–3 Minute Demo Script (Dec 29)

1. **Hook (20s):** Open `/app` — explain how health-conscious consumers struggle to decode Indian packaged labels beyond marketing claims.
2. **Hero Pack — `AKH006` Unibic Kaju Biskut (60s):** Show the front (*"NO PALM OIL · NO MAIDA"*), then scan the back label. Highlight the **Origin (Karnataka FSSAI)**, **Shelf-Life (`days remaining`)**, **Diet Pros vs. Cons**, **3 synthetic dyes (`INS 102, 110, 124`)**, and plain-English **Chemical Decoder** (`INS 500` vs. `INS 124`).
3. **Compare Pack — `AKH007` Coca-Cola 740 ml (25s):** Highlight `10.6 g` added sugar/100ml, **`INS 338` Phosphoric Acid**, and **Caffeine** advisory.
4. **Multilingual Voice + Q&A (30s):** Play the **Telugu / Hindi Bulbul v4** summary and ask a follow-up question.
5. **Human-in-the-Loop + Reviews + Metrics (30s):** Open **Vision AI Studio** → *Correct OCR*, submit a **Product Review / Flag Label**, and show `/admin` + the live `0.833 → 1.000` F1 evaluation jump.

---

## Quick Start

### 1. Backend (FastAPI)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit backend/.env and add your SARVAM_API_KEY (never commit .env!)
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Next.js 15)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

### 3. Tests & Evaluation
```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v              # 9/9 unit tests (isolated temp DB)
.\.venv\Scripts\python.exe eval\evaluate.py --dataset eval\real_packs_eval.json --offline --output eval_results.json
.\.venv\Scripts\python.exe eval\evaluate.py --dataset eval\real_packs_eval.json --output eval_results.json
```

---

## Security & Privacy Notes
- **Zero committed secrets:** `.env`, `.env.local`, `frontend/.env.local`, `.neon`, `backend/data/akhanda.db`, `traces.jsonl`, `eval_results.json`, and `dataset/external_images/` are gitignored.
- **Upload safety (`INV-10`):** Enforces `10 MB` cap, image MIME allowlist, **`16,000,000 px`** max, and strict **`< 4,096 px`** post-EXIF edge limit (`4096×4096` rejected with HTTP `413`).
- **Password hashing:** Salted `pbkdf2_sha256` with transparent upgrade-on-login for legacy SHA-256 accounts.
- **Medical disclaimer:** Outputs are informational label/evidence analyses, not medical diagnoses.
