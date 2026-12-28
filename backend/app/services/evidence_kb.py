"""
Evidence Knowledge Base (FSSAI / WHO / ICMR-NIN / EFSA).
Provides source-grounded regulatory & scientific citations for ingredients,
nutrients, and additives prior to LLM explanation.
"""

from app.schemas import EvidenceCitation, ProductData, UserProfile

EVIDENCE_RECORDS: list[dict] = [
    {
        "keywords": ["sugar", "sugars", "added sugar", "invert sugar", "hfcs", "corn syrup", "maltodextrin"],
        "source_name": "WHO Guideline: Sugars Intake for Adults and Children",
        "jurisdiction": "Global (WHO)",
        "publication_year": 2015,
        "evidence_type": "regulatory_guideline",
        "summary": "WHO strongly recommends reducing free sugars to <10% of total energy intake (ideally <5%) to lower metabolic and dental risk.",
    },
    {
        "keywords": ["sodium", "salt", "iodised salt", "iodized salt", "621", "627", "631", "635"],
        "source_name": "WHO Global Sodium Benchmarks & ICMR-NIN Dietary Guidelines",
        "jurisdiction": "India / Global",
        "publication_year": 2024,
        "evidence_type": "regulatory_guideline",
        "summary": "ICMR-NIN recommends limiting sodium intake to <=2000 mg/day (~5 g salt) to reduce hypertension and cardiovascular risk.",
    },
    {
        "keywords": ["palm oil", "palmolein", "hydrogenated", "saturated fat", "trans fat"],
        "source_name": "WHO REPLACE Trans Fat & Saturated Fat Guidance",
        "jurisdiction": "Global (WHO)",
        "publication_year": 2023,
        "evidence_type": "regulatory_guideline",
        "summary": "WHO advises keeping saturated fat <10% of energy and eliminating industrially produced trans fats from partially hydrogenated oils.",
    },
    {
        "keywords": ["211", "202", "224", "319", "320", "471", "476", "150", "102", "110", "129"],
        "source_name": "FSSAI Food Safety and Standards (Food Products Standards & Food Additives)",
        "jurisdiction": "India (FSSAI)",
        "publication_year": 2023,
        "evidence_type": "regulatory_standard",
        "summary": "FSSAI regulates INS food additives with Acceptable Daily Intake (ADI) limits; frequent ultra-processed intake can exceed conservative thresholds.",
    },
    {
        "keywords": ["acne", "skin", "pcos", "hormonal", "maltodextrin", "maida", "refined wheat flour"],
        "source_name": "High-Glycemic Load & Sebum/Insulin-IGF-1 Association Reviews",
        "jurisdiction": "Peer-Reviewed Nutrition",
        "publication_year": 2022,
        "evidence_type": "scientific_association",
        "summary": "High-glycemic refined carbohydrates and added sugars are associated with post-prandial insulin/IGF-1 spikes that may aggravate sebum production in sensitive individuals.",
    },
    {
        "keywords": ["950", "951", "955", "960", "steviol", "sucralose", "aspartame"],
        "source_name": "WHO Guideline on Use of Non-Sugar Sweeteners (NSS)",
        "jurisdiction": "Global (WHO)",
        "publication_year": 2023,
        "evidence_type": "regulatory_guideline",
        "summary": "WHO advises against relying on non-sugar sweeteners for long-term weight control and notes potential metabolic/microbiome considerations.",
    },
]


def retrieve_relevant_evidence(product: ProductData, profile: UserProfile) -> list[EvidenceCitation]:
    text = (
        f"{product.ingredients_text} {' '.join(product.additives_tags)} "
        f"{' '.join(profile.goals)} {' '.join(profile.sensitivities)}"
    ).lower()

    n = product.nutrition
    if n.sugars_g and n.sugars_g >= 10:
        text += " sugar"
    if n.sodium_mg and n.sodium_mg >= 400:
        text += " sodium"
    if n.saturated_fat_g and n.saturated_fat_g >= 4:
        text += " saturated fat"

    citations: list[EvidenceCitation] = []
    for rec in EVIDENCE_RECORDS:
        if any(kw in text for kw in rec["keywords"]):
            citations.append(
                EvidenceCitation(
                    source_name=rec["source_name"],
                    jurisdiction=rec["jurisdiction"],
                    publication_year=rec["publication_year"],
                    evidence_type=rec["evidence_type"],
                    summary=rec["summary"],
                )
            )
    return citations
