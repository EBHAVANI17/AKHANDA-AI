# Akhanda AI — Dec 29 Hackathon Demo Script & Pitch Outline

**Total Demo Video Length:** 2 minutes 30 seconds  
**Live GitHub:** https://github.com/EBHAVANI17/AKHANDA-AI  
**Suggested Track:** Hit the Gym (Backup: Open Initiative)

---

## 1. Word-for-Word Video Narration Script (2:30)

### 0:00 – 0:20 · Hook (The Real Problem)
> "Walk into any Indian kirana store and pick up a biscuit pack. The front shouts *'NO PALM OIL · NO MAIDA'*. Most food scanner apps only look up the barcode in crowdsourced databases — and if the entry is missing, they tell you the food is **safe**.  
> That's why we built **Akhanda AI** — a multimodal Indian packaged-food intelligence scanner powered by **Sarvam Vision**, **Sarvam 105B**, and **Bulbul v4** voice."

### 0:20 – 1:15 · Hero Demo: `AKH006` — Unibic Swaadesi Kaju Biskut
- **On screen:** Show the front photo (*"NO PALM OIL · NO MAIDA"*), then run `/app` on `dataset/raw/AKH006/back.jpg`.
> "Watch what happens with this real ₹240 biscuit pack.  
> Open Food Facts had **zero ingredients** for this barcode — so a barcode-only app gave it **`95 / safe`**.  
> When Akhanda AI detects an incomplete record, it automatically falls back to **Sarvam Vision (`doc_ai.parse`)**. In under 8 seconds it reads the entire back label, extracts the **Karnataka FSSAI license** (`11222999000012`), **MFG date** (`08/10/2026`), and **Use-By date** (`07/04/2027` — days remaining!).  
> Our **Deterministic Rule Engine (`v2.3.0`)** + **`sarvam-105b`** catches **`19.72 g` added sugar/100g** and **6/6 additives** — including **3 synthetic azo dyes: `INS 102`, `INS 110`, and `INS 124`** — dropping the score to **`25 / avoid_regularly`**.  
> And notice the **Chemical Decoder**: for every single chemical it tells a diet-focused person *what role it plays*, *why the company added it*, and *how it affects your body* — comparing harmless baking soda (`INS 500`) vs. synthetic dye `INS 124`."

### 1:15 – 1:40 · Second Pack: `AKH007` — Coca-Cola 740 ml
- **On screen:** Switch to `AKH007` (`dataset/raw/AKH007/back.jpg`).
> "On a 740 ml Coca-Cola bottle — where the barcode isn't even visible — Sarvam Vision extracts **Gurugram FSSAI**, `10.6 g` added sugar/100ml (`42.4%` RDA per serve), **caffeine (`8.7 mg/100g`)**, and **`INS 338` (Phosphoric Acid)** with enamel and phosphate advisories — **100% live additive recall**."

### 1:40 – 2:00 · Multilingual Voice + Follow-Up Q&A (`bulbul:v4-flash`)
- **On screen:** Switch language to **Telugu (`te-IN`)** or **Hindi (`hi-IN`)**, click **Listen to Report**, then ask *"Can an acne-prone person eat this daily?"*.
> "Not everyone reads English nutrition jargon. With one tap, **Sarvam Bulbul v4** reads the summary aloud in **English, Hindi, or Telugu** in under 1 second — and users can ask voice or text follow-up questions grounded strictly in the pack's data."

### 2:00 – 2:30 · Trust Loop, Evaluation & Close
- **On screen:** Click **Vision AI Studio** → *Correct OCR*, scroll to **Product Review / Flag Label**, then briefly show `/admin` and the benchmark table.
> "Because trust matters, users can inspect bounding boxes, correct OCR mistakes, and flag bad label data.  
> Across our **6 verified real Indian packs**, adding automatic incomplete-OFF → Sarvam Vision fallback boosted live end-to-end **F1 from `0.857` → `1.000`** and **additive recall from `0.543` → `0.771`** — and across **50 Indian Open Food Facts records**, our `v2.3.0` rule engine increased detected warnings from **`147` → `196` (+33%)**.  
> Built with **FastAPI, Next.js 15, Sarvam AI, and Neon Lakebase Postgres**. Scan smarter. Eat consciously. Thank you!"

---

## 2. 7-Slide Pitch Deck Outline

1. **Title:** Akhanda AI — Evidence-Backed Indian Food Label Intelligence *(Sarvam Vision · 105B · Bulbul v4)*
2. **Problem:** Front-of-pack marketing claims + incomplete Indian barcode databases hide added sugar, palm oil, and synthetic dyes.
3. **Hero Evidence (`AKH006`):** Side-by-side `95 / safe` (OFF-only) vs. **`25 / avoid_regularly`** (Akhanda + Sarvam Vision, `6/6` additives caught live).
4. **How It Works:** Mermaid pipeline (`Barcode / Photo → Incomplete-OFF Fallback → Sarvam Vision → Deterministic FSSAI/WHO Rule Engine v2.3.0 → sarvam-105b JSON → Bulbul v4 TTS`).
5. **Product Experience:** Origin/FSSAI/Shelf-Life, Diet Pros & Cons, Plain-English Chemical Decoder, Vision Studio OCR Correction, Product Review & Flag-Label Loop.
6. **Verified Metrics:** Live 6-pack table (`0.833 → 1.000` Accuracy/F1, `0.543 → 0.771` Additive Recall) + 50-pack OFF rule benchmark (`147 → 196` warnings) + `9/9` automated tests + PG16 `INV-01`–`INV-10` invariants. *(Honest note: `n = 6` real packs today; expanding to 20–30+.)*
7. **Roadmap & Impact:** Expand crowdsourced verified Indian pack dataset (`200–300+` SKUs), full Neon Postgres + Managed Auth cutover, mobile camera PWA, and B2B/MCP food-intelligence APIs.

---

## 3. Pre-Recording Checklist (2 Minutes Before Recording)

- [ ] Start backend (`backend\.venv\Scripts\uvicorn.exe app.main:app --port 8000`) & verify `http://localhost:8000/health` returns `"sarvam": true`.
- [ ] Start frontend (`cd frontend && npm run dev`) & open `http://localhost:3000/app`.
- [ ] Keep `dataset/raw/AKH006/back.jpg` and `dataset/raw/AKH007/back.jpg` ready in one folder for instant drag-and-drop.
- [ ] Test **1 audio playback** (`en-IN` or `te-IN`) beforehand so speaker volume & microphone are balanced.
- [ ] Never show `backend/.env` or `.env.local` on screen during recording!

---

## 4. Likely Judge Q&A Cheat-Sheet

- **"Why not just use an LLM directly without a rule engine?"**  
  LLMs can hallucinate thresholds or miss parenthetical Indian codes like `(508, 635)` or `(415 & 412)`. Our deterministic FSSAI/WHO/INS engine (`v2.3.0`) computes exact flags, penalties, origin, and shelf-life first — `sarvam-105b` explains grounded facts, never inventing missing nutrition numbers.
- **"How accurate is it right now?"**  
  Be transparent: on **`n = 6` verified real Indian packs**, live end-to-end F1 is **`1.000`** (up from `0.857` before our incomplete-OFF fallback) and additive recall is **`0.771`** (up from `0.543`). We also benchmarked **`50` Indian Open Food Facts records** (`196` rule warnings) and built a human-in-the-loop Review + OCR Correction loop to grow to 200–300+ verified packs.
- **"How do you use Sarvam AI deeply?"**  
  All 3 core APIs in one product loop: **`doc_ai.parse`** (async polling + layout blocks for Indian labels), **`sarvam-105b`** (`reasoning_effort="low"`, `response_format={"type": "json_object"}` for reliable structured clinical-style reports), and **`bulbul:v4-flash`** (sub-second `en-IN`/`hi-IN`/`te-IN` voice reports).
