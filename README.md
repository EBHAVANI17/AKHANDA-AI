# Akhanda AI — Food Intelligence & Label Scanner

> **Understand packaged food packaging. Verify what's extracted. Explain every chemical, origin, shelf-life, and diet impact — with multilingual voice.**

Built for the **Sarvam AI Hackathon (Dec 28–29, 2026)** for health-conscious individuals, skin/acne-sensitive users, hormonal/PCOS management, and gut/preservative-sensitive consumers — across any Indian packaged food from ₹1 snacks to premium imports.

---

## Why this matters

Barcode apps rely on public databases, and Indian records there are often incomplete. For our hero pack, **Unibic Swaadesi Kaju Biskut** ("NO PALM OIL · NO MAIDA" on the front), the public record had no ingredients at all, so a barcode-only check once scored it 95 and "safe".

Akhanda says "not enough information" when a label was not read, and asks for a photo. From the photo it finds six additives, including three synthetic dyes (INS 102, 110, 124), and 19.72 g of added sugar per 100 g: **high risk, 10 to 16 out of 100** depending on what is read from the pack.

## What it does

- **Scan** a barcode (Open Food Facts) or a photo of the label (Sarvam Vision). A photo fills gaps in a barcode record.
- **Score with rules, explain with AI.** Fixed rules decide the score and verdict. The AI only explains them, and if it is down the rules-only report still works.
- **Allergy warnings** for peanut, nuts, milk, gluten, soya, egg, fish, shellfish, sesame, mustard and any food you type, including Indian names and "may contain" text. If nothing is found it says "not seen in the text we read", never "safe".
- **23 languages, text and voice:** English and all 22 scheduled Indian languages, for screens, reports, listening and questions.
- **Medicines, for knowledge only.** A photo of a medicine pack shows its contents, general use, cautions and expiry date, warns about listed allergies (including families such as penicillin), and always says to contact a doctor or pharmacist. It gives no score or dose, and the AI does not write any of the medicine facts.
- **Ask** a question by typing or speaking.
- **Accounts are optional.** Signing in (Neon Auth) keeps a scan history. People can download or delete their data.
- **Phone first:** installable, works from 320 px wide, and right to left for Urdu and Kashmiri.

## Measured results (29 Dec 2026)

Six photographed Indian packs in `backend/eval/real_packs_eval.json`. This is a small sample: treat it as a regression check, not as proof of accuracy.

| | Rules only, on checked label text | From the photo (3 runs) | From the barcode, photo if needed |
| --- | --- | --- | --- |
| Packs given a verdict | 6 of 6 | 5 of 6 | 6 of 6 |
| Verdicts that were right | 6 of 6 | 5 of 5 | 6 of 6 |
| Additives found | 100% | 93% | 74% |
| Allergens found | 19 of 19 | 19 of 19 | 19 of 19 |
| Nutrition values right | 50 of 50 | 41 of 50 | 40 of 50 |

- The photo without a verdict had its nutrition table read one row out of step. The app noticed that the numbers were impossible and said "not enough information".
- Two codes hidden by glare on one pack are reported as "check it on the pack" instead of being named wrongly.
- Public barcode records can be old or incomplete, so those results ask for a photo of the label.

## Known limits

- The nutrition and additive rules have **not been reviewed by a qualified nutrition professional**.
- The medicine list (`backend/app/data/medicines.json`) covers common medicines only and has **not been reviewed by a pharmacist**. It was tested on two made-up packs, not on real ones.
- Translations are made by a machine and **not checked by native speakers**. Warnings, verdicts and food names therefore always show the English too. Manipuri, Kashmiri and Bodo were the weakest.
- Sarvam's voice supports 11 of the languages. The other 12 are read by the closest voice, so the accent differs.
- Free-text allergies typed in an Indian script are matched only when the user allows sharing with the AI, because they must be translated first.

## How it fits together

```mermaid
flowchart LR
    P[Phone: Next.js app] --> API[FastAPI]
    P --> NA[Neon Auth]
    API --> OFF[Open Food Facts]
    API --> SV[Sarvam Vision]
    OFF --> R[Rules: score, verdict, allergens]
    SV --> R
    R --> L[Sarvam 105B explains<br/>backup: Groq]
    L --> T[Sarvam Translate and Bulbul voice]
    API --> DB[(Neon Postgres, schema scanner)]
```

`backend/db/` holds an older, larger database design that the app does not use.

## Run it on your computer

Needs Python 3.13 and Node 22.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements-dev.txt
Copy-Item .env.example .env      # then add SARVAM_API_KEY
.\.venv\Scripts\uvicorn app.main:app --reload --port 8000
```

```powershell
cd frontend
npm install
npm run dev                      # http://localhost:3000
```

Without `DATABASE_URL` scanning works, but accounts, history and reviews do not. With it, tables are created when the server starts. Or run everything with `docker compose up --build`.

**Make someone an admin:** they create an account and sign in once, then run `.\.venv\Scripts\python -m app.make_admin their@email` in `backend`.

**Try it on a real phone:** browsers allow the camera, microphone and sign-in only over HTTPS (or `localhost`), so use the deployed site.

Looking after the live app (alerts, staging, undoing a release, backups): see [OPERATIONS.md](OPERATIONS.md).

## Tests

```powershell
cd backend
.\.venv\Scripts\ruff check .
.\.venv\Scripts\python -m unittest            # account tests need TEST_DATABASE_URL (a throwaway Postgres)
.\.venv\Scripts\python eval\evaluate.py --dataset eval\real_packs_eval.json --offline --min 0.9
.\.venv\Scripts\python eval\evaluate.py --dataset eval\real_packs_eval.json --photos   # uses Sarvam credits
cd ..\frontend
npm run lint; npm run typecheck
npm run test:e2e                               # three phone sizes, all languages
```

After changing `frontend/src/i18n/en-IN.json`, run `python scripts/translate_ui.py` in `backend`.

## Put it online

1. **Backend on Render** from `render.yaml`. Set `SARVAM_API_KEY`, `DATABASE_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_JWKS_URL` and `ALLOWED_ORIGINS` (the website address). `GROQ_API_KEY` is an optional backup.
2. **Frontend on Vercel** with root folder `frontend`. Set `NEXT_PUBLIC_API_BASE_URL` (the Render address) and `NEON_AUTH_BASE_URL`.
3. **Neon Auth:** run `neon neon-auth domain add https://your-site`, and set up your own email sender before real users arrive.
4. **Edge function:** run `neon deploy` so that the old public `/scans` address disappears.
5. **Check the rate limit:** guests are limited by internet address, read from the `cf-connecting-ip` header. Send a few requests with a made-up `CF-Connecting-IP` header and confirm in the `usage_counters` table that they all count as one visitor.

## Safety and privacy

- Health goals and allergies stay on the phone. They reach the AI provider only if the user turns that on.
- Photos are not stored, and location data is removed before a photo is sent for reading.
- Each guest, user and day has a spending limit. Text from labels is treated as data, never as instructions.
- This app gives information about labels. It is not medical advice.
