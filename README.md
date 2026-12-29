# Akhanda AI — Food Intelligence & Label Scanner

Built for the **Sarvam Year-End Hackathon** (Dec 25 to 29, 2026), track **Resolution: Hit the Gym**.

> **Understand packaged food packaging. Verify what's extracted. Explain every additive, allergen, origin, shelf-life, and diet impact — with multilingual voice.**

Built for health-conscious individuals, skin/acne-sensitive users, hormonal/PCOS management, and gut/preservative-sensitive consumers — across Indian packaged foods from ₹1 snacks to imported goods.

---

## Try it

- **Live app:** <https://akhanda-ai.vercel.app/app>. No sign-in is needed to scan. No pack in hand? Tap **Example report**. The free server sleeps when idle, so the first scan can take up to a minute.
- **Demo video:** <https://akhanda-ai.vercel.app/demo.mp4>
- **Sample label photos:** [AKH006 back](dataset/raw/AKH006/back.jpg) and [AKH007 back](dataset/raw/AKH007/back.jpg)

## Sarvam products used

| Sarvam product | What it does in Akhanda AI | Where in the code |
| --- | --- | --- |
| **Sarvam Vision** (Document AI, `doc_ai.parse`) | Reads the back of the pack: nutrition table, ingredients, INS codes, dates | [sarvam_vision.py](backend/app/services/sarvam_vision.py) |
| **Sarvam 105B** (`sarvam-105b`) | Explains the rule engine's verdict in plain words; it cannot change the score | [llm_client.py](backend/app/services/llm_client.py) |
| **Sarvam Translate** (`sarvam-translate:v1`) | Reports and app text in 22 Indian languages | [languages.py](backend/app/services/languages.py) |
| **Bulbul v4 Flash** (`bulbul:v4-flash`) | Reads the report aloud | [tts_service.py](backend/app/services/tts_service.py) |
| **Saaras v4** (`saaras:v4`) | Turns a spoken question into text | [stt_service.py](backend/app/services/stt_service.py) |

Groq is only a backup when Sarvam is unavailable: explanations, translation for 11 major languages, and spoken questions. If Bulbul cannot answer, the phone's own voice reads the text. Label photos always need Sarvam Vision. Every demo in the video uses Sarvam.

## Run it

You need Python 3.13, Node.js 20.9 or newer, and a Sarvam API key. The commands are for Windows PowerShell, from the project folder.

**1. Backend**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
copy .env.example .env      # then put your key in SARVAM_API_KEY
.\.venv\Scripts\python -m uvicorn app.main:app --port 8010
```

**2. Frontend**, in a second terminal

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:3010>. Scanning works without a database or an account.

If port 8010 is taken, start the backend on another port, such as `--port 8020`, and put `NEXT_PUBLIC_API_BASE_URL=http://localhost:8020` in `frontend/.env.local`.

## Why this matters

Barcode-only apps rely on public databases where Indian product records are frequently incomplete. On our hero pack, **Unibic Swaadesi Kaju Biskut** (*"NO PALM OIL · NO MAIDA"* on the front), the public record had no ingredients at all — so a barcode-only check once scored it `95 / safe`.

Akhanda AI refuses to guess when label details are missing and asks for a photo instead. From the back-label photo it catches six additives — including three synthetic dyes (`INS 102`, `INS 110`, `INS 124`) — and `19.72 g` of added sugar per 100 g: **high risk**.

## What it does

- **Scan a barcode or label photo.** A clear back-label photo fills in gaps whenever a barcode record is missing or incomplete.
- **Deterministic scoring, plain-English explanations.** Fixed nutrition and additive rules decide the score and verdict; AI only explains those facts clearly and never invents missing numbers.
- **Allergy warnings** for peanut, tree nuts, milk, gluten, soya, egg, fish, shellfish, sesame, mustard, and any custom food you type — including Indian names and *"may contain"* lines. If nothing is found it says *"not seen in the text we read"*, never *"safe"*.
- **Says what it does not know, and who to ask.** Every food report lists what could not be read, and shows the maker's contact details if they are printed on the pack, the FSSAI food safety helpline and the National Consumer Helpline. It never states facts about a company from the AI's memory.
- **A health profile that changes the report.** Age group and conditions such as diabetes, high blood pressure, kidney disease or pregnancy add their own warnings, worked out by fixed rules.
- **23 languages, text and voice:** English and all 22 scheduled Indian languages, including right-to-left display for Urdu and Kashmiri.
- **Medicines, for knowledge only.** A photo of a medicine pack summarizes its contents, general use, cautions, and expiry date, warns about listed allergies (including families such as penicillin), and always advises checking with a doctor or pharmacist. No score, no dose.
- **Ask follow-up questions** by typing or speaking, grounded in the scanned pack.
- **Optional accounts & privacy control.** Save scan history if you choose to sign in, and download or delete your data anytime.
- **Phone-first experience:** Installable on mobile home screens and designed for small screens.

## Measured results (Dec 29, 2026)

Evaluated on real photographed Indian retail packs. This is a small starter sample — treat it as a regression check, not final proof of accuracy.

| Metric | Checked label text (rules) | From the photo (3 runs) | Barcode + photo fallback |
| --- | --- | --- | --- |
| Packs given a verdict | 6 of 6 | 5 of 6 | 6 of 6 |
| Correct verdicts | 6 of 6 | 5 of 5 | 6 of 6 |
| Additives found | 100% | 93% | 74% |
| Allergens found | 19 of 19 | 19 of 19 | 19 of 19 |
| Nutrition values correct | 50 of 50 | 41 of 50 | 40 of 50 |

- When a nutrition table was read slightly out of alignment, the app caught the impossible numbers and reported *"not enough information"* instead of guessing.
- Additive codes obscured by glare are marked *"check it on the pack"* instead of being guessed incorrectly.
- Incomplete public barcode entries prompt users to scan the back label.

## Known limits

- Nutrition and additive rules have **not yet been reviewed by a qualified nutrition professional**.
- Medicine reference entries cover common items only and have **not yet been reviewed by a pharmacist**.
- Machine translations have **not been verified by native speakers** — warnings, verdicts, and product names always display English alongside the chosen language.
- Voice output uses the closest available voice for languages without a dedicated voice, so accents may vary.

## Safety and privacy

- Health goals and allergies stay on your device unless you explicitly opt in to share them for translation or tailored explanations.
- Uploaded scan photos are not stored permanently, and location metadata is stripped before reading.
- Text printed on packaging is treated strictly as untrusted data.
- **This app provides label information only — it is not medical advice.**

## License

MIT, see [LICENSE](LICENSE). A few interface components come from other projects under their own licences: see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
