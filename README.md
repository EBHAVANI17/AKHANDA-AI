# Akhanda AI — Food Intelligence & Label Scanner

> **Understand packaged food packaging. Verify what's extracted. Explain every additive, allergen, origin, shelf-life, and diet impact — with multilingual voice.**

Built for health-conscious individuals, skin/acne-sensitive users, hormonal/PCOS management, and gut/preservative-sensitive consumers — across Indian packaged foods from ₹1 snacks to imported goods.

---

## Why this matters

Barcode-only apps rely on public databases where Indian product records are frequently incomplete. On our hero pack, **Unibic Swaadesi Kaju Biskut** (*"NO PALM OIL · NO MAIDA"* on the front), the public record had no ingredients at all — so a barcode-only check once scored it `95 / safe`.

Akhanda AI refuses to guess when label details are missing and asks for a photo instead. From the back-label photo it catches six additives — including three synthetic dyes (`INS 102`, `INS 110`, `INS 124`) — and `19.72 g` of added sugar per 100 g: **high risk**.

## What it does

- **Scan a barcode or label photo.** A clear back-label photo fills in gaps whenever a barcode record is missing or incomplete.
- **Deterministic scoring, plain-English explanations.** Fixed nutrition and additive rules decide the score and verdict; AI only explains those facts clearly and never invents missing numbers.
- **Allergy warnings** for peanut, tree nuts, milk, gluten, soya, egg, fish, shellfish, sesame, mustard, and any custom food you type — including Indian names and *"may contain"* lines. If nothing is found it says *"not seen in the text we read"*, never *"safe"*.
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

MIT — see [LICENSE](LICENSE).
