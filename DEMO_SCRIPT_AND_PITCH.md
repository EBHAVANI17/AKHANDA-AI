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
> Open Food Facts had **zero ingredients** for this barcode — so our own first, barcode-only version gave it **`95 / safe`**.  
> When a record is incomplete, Akhanda now says so and asks for a photo. In about 9 seconds **Sarvam Vision (`doc_ai.parse`)** reads the entire back label, extracts the **Karnataka FSSAI license** (`11222999000012`), **MFG date** (`08/10/2026`), and **Use-By date** (`07/04/2027` — days remaining!).  
> Our **rule engine** decides the score, and **`sarvam-105b`** only explains it. It catches **19.72 g of added sugar per 100 g** and **6 of 6 additives**, including **3 synthetic dyes: `INS 102`, `INS 110` and `INS 124`**. The verdict: **high risk**.  
> And notice the **Chemical Decoder**: for every single chemical it tells a diet-focused person *what role it plays*, *why the company added it*, and *how it affects your body* — comparing harmless baking soda (`INS 500`) vs. synthetic dye `INS 124`."

### 1:15 – 1:40 · Second Pack: `AKH007` — Coca-Cola 740 ml
- **On screen:** Switch to `AKH007` (`dataset/raw/AKH007/back.jpg`).
> "On a 740 ml Coca-Cola bottle — where the barcode isn't even visible — Sarvam Vision reads `10.6 g` of added sugar per 100 ml and finds **`INS 338` (phosphoric acid)** and **`INS 150d` (caramel colour)**: both additives on the label."

### 1:40 – 2:00 · Multilingual Voice + Follow-Up Q&A (`bulbul:v4-flash`)
- **On screen:** Switch to any Indian language, tap **Listen to the report**, then tap **Ask by voice** and ask *"Can I eat this every day?"* in that language.
> "Not everyone reads English nutrition jargon. The whole app works in **English and all 22 scheduled Indian languages**. With one tap, **Sarvam Bulbul v4** reads the report aloud, and you can ask follow-up questions by voice or text."

### 2:00 – 2:30 · Trust Loop, Evaluation & Close
- **On screen:** Add **Peanut** or **Cashew** in **Profile** and show the red allergy warning. Open **Correct what was read**, then the feedback box.
> "Because trust matters, allergies are checked by rules, not by the AI, and the app never says a pack is safe for an allergy. Users can correct a wrong reading and report bad data. Your health details stay on your phone unless you allow sharing.  
> On our **6 real Indian packs**, all 6 verdicts were right in a live run. That is a small test, and growing it is our next step.  
> Built with **FastAPI, Next.js 15, Sarvam AI, and Neon Lakebase Postgres**. Scan smarter. Eat consciously. Thank you!"

---

## 2. 7-Slide Pitch Deck Outline

1. **Title:** Akhanda AI — Evidence-Backed Indian Food Label Intelligence *(Sarvam Vision · 105B · Bulbul v4)*
2. **Problem:** Front-of-pack marketing claims + incomplete Indian barcode databases hide added sugar, palm oil, and synthetic dyes.
3. **Hero Evidence (`AKH006`):** Side-by-side `95 / safe` (OFF-only) vs. **high risk** (Akhanda + Sarvam Vision, 6 of 6 additives found live).
4. **How It Works:** Mermaid pipeline (`Barcode / Photo → Incomplete-OFF Fallback → Sarvam Vision → Deterministic FSSAI/WHO Rule Engine → sarvam-105b explanation → Translation → Bulbul v4 voice`).
5. **Product Experience:** Allergy warnings, origin and expiry, good and bad points, plain-language additives, label correction, voice questions, 23 languages.
6. **Measured results:** 6 real packs, live: 6 of 6 verdicts right by barcode; from photos alone 5 of 5 right with 1 "not enough information", 93% of additives and all 19 allergens found. Say openly that the sample is small and that no nutrition professional has reviewed the rules yet.
7. **Roadmap & Impact:** 200+ verified Indian packs, review by nutrition professionals and native speakers, food-intelligence APIs.

---

## 3. Pre-Recording Checklist (2 Minutes Before Recording)

- [ ] Start backend (`backend\.venv\Scripts\uvicorn.exe app.main:app --port 8000`) & check that `http://localhost:8000/ready` says `ok`.
- [ ] Start frontend (`cd frontend && npm run dev`) & open `http://localhost:3000/app`.
- [ ] Keep `dataset/raw/AKH006/back.jpg` and `dataset/raw/AKH007/back.jpg` ready in one folder for instant drag-and-drop.
- [ ] Use the phone view in Chrome (F12, then the phone icon) or the deployed site on a real phone.
- [ ] Test **1 audio playback** (`en-IN` or `te-IN`) beforehand so speaker volume & microphone are balanced.
- [ ] Never show `backend/.env` or `.env.local` on screen during recording!

---

## 4. Likely Judge Q&A Cheat-Sheet

- **"Why not just use an LLM directly without a rule engine?"**  
  LLMs can hallucinate thresholds or miss parenthetical Indian codes like `(508, 635)` or `(415 & 412)`. Our rules compute the score, allergens and shelf life first. `sarvam-105b` only explains them and cannot change them; if it is down, the report still works.
- **"How accurate is it right now?"**  
  Be transparent: on **6 real Indian packs**, all 6 live verdicts were right, and from photos the app found 93% of the additives and all 19 allergens. Six packs is too few to claim general accuracy. No nutrition professional has reviewed the rules yet, and translations are machine-made.
- **"How do you use Sarvam AI deeply?"**  
  Five Sarvam APIs in one product loop: **`doc_ai.parse`** (async polling + layout blocks for Indian labels), **`sarvam-105b`** (`reasoning_effort="low"`, `response_format={"type": "json_object"}` for reliable structured clinical-style reports), **`bulbul:v4-flash`** (voice), **`saaras:v4`** (spoken questions) and **Sarvam Translate** (22 Indian languages).
