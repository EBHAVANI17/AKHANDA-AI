# Akhanda Food Scanner — Sarvam AI Hackathon Project

An AI-powered packaged & preservative food scanner built for health-conscious individuals, patients, and anyone managing sugar, oil, skin sensitivities (e.g. acne triggers), hormonal balance, or gut/microbiome health.

Works across **any packaged food** (from ₹1 chocolates and street-side snacks to premium imported goods):
1. **Barcode Lookup** via [Open Food Facts](https://world.openfoodfacts.org/) (covers many Indian & global brands).
2. **Sarvam Vision Fallback** — if a barcode isn't found (or the user uploads a back-of-pack photo), **Sarvam Vision** extracts the ingredients, nutrition table, and preservatives/additives.
3. **Personalized Health & Risk Report (`sarvam-105b`)** — evaluates carbohydrates, protein, added sugars, refined oils, E-numbers/preservatives, and flags **future health risks**, **skin/hormonal triggers**, and **addiction/gut-microbiome effects** tailored to the user's profile.
4. **Multilingual Voice Report (`bulbul:v4-flash`)** — reads the summary aloud in **Telugu (`te-IN`)**, **Hindi (`hi-IN`)**, or **English (`en-IN`)**.
5. **Evaluation Harness** — measures **Accuracy, Precision, Recall, and F1** on your 20–30 photographed packs for the Dec 29 demo.

---

## Architecture

```
AKHANDA AI - SARVAM AI/
├── backend/                  # Python FastAPI + Sarvam AI SDK
│   ├── app/
│   │   ├── main.py           # REST API endpoints (/api/analyze/barcode, /api/analyze/label, /api/tts)
│   │   ├── config.py         # Environment & model configuration
│   │   ├── schemas.py        # Pydantic request/response schemas
│   │   └── services/
│   │       ├── open_food_facts.py  # Barcode lookup & nutrition normalization
│   │       ├── sarvam_vision.py    # Sarvam Vision label OCR & structured extraction
│   │       ├── risk_analyzer.py    # Sarvam 105B personalized health & future-risk report
│   │       └── tts_service.py      # Sarvam Bulbul TTS (te-IN / hi-IN / en-IN)
│   └── eval/
│       ├── dataset_template.json   # Ground-truth schema for 20-30 test packs
│       └── evaluate.py             # Accuracy, Precision, Recall, F1 calculator
└── frontend/                 # Next.js (App Router) + Tailwind CSS mobile-first web app
    └── src/
        ├── app/page.tsx      # Scanner UI, health profile selector, risk report & voice player
        └── lib/api.ts        # Typed API client
```

---

## 2-Day Hackathon Plan (Dec 28–29)

### Tonight (Dec 27)
- Add your `SARVAM_API_KEY` to `backend/.env` (copy from `backend/.env.example`).
- Photograph **20–30 packaged foods** (front + back nutrition/ingredients label), from ₹1–₹5 chocolates to biscuits, noodles, and drinks.

### Day 1 (Dec 28) — Core Build
1. Start backend & frontend locally and verify `/health`, barcode lookup, and Sarvam Vision label OCR.
2. Test personalized `sarvam-105b` reports across profiles (Low Sugar, Acne/Skin Sensitive, Hormonal/PCOS, Gut & Preservative Sensitive).
3. Test `bulbul:v4-flash` voice output in English, Hindi, and Telugu.
4. Deploy frontend (Vercel) & backend (Render/Railway/Cloud Run) if needed for live demo.

### Day 2 (Dec 29) — Evaluation & Submission
1. Fill `backend/eval/dataset_template.json` with ground-truth labels for your 20–30 packs.
2. Run `python eval/evaluate.py` to generate **Accuracy, Precision, Recall, and F1** metrics.
3. Record demo video & submit before midnight.

---

## Quick Start

### 1. Backend (FastAPI)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env and paste your SARVAM_API_KEY
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Next.js)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.
