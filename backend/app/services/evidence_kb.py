"""Published guidance shown next to a report. A citation supports the general rule, not a claim about the product."""

import re

from app.schemas import AdditiveFlag, EvidenceCitation, NutritionFacts, ProductData

_SWEETENERS = {"950", "951", "954", "955", "960", "961"}

WHO_SUGAR = EvidenceCitation(
    source_name="WHO Guideline: Sugars Intake for Adults and Children",
    jurisdiction="Global (WHO)",
    publication_year=2015,
    evidence_type="regulatory_guideline",
    summary="Keep free sugars below 10% of daily energy, ideally below 5%.",
)
SODIUM = EvidenceCitation(
    source_name="ICMR-NIN Dietary Guidelines for Indians",
    jurisdiction="India",
    publication_year=2024,
    evidence_type="regulatory_guideline",
    summary="Keep salt to about 5 g a day (2000 mg sodium) to lower the risk of high blood pressure.",
)
FATS = EvidenceCitation(
    source_name="WHO Guideline: Saturated and Trans-Fatty Acid Intake",
    jurisdiction="Global (WHO)",
    publication_year=2023,
    evidence_type="regulatory_guideline",
    summary="Keep saturated fat below 10% and trans fat below 1% of daily energy.",
)
ADDITIVES = EvidenceCitation(
    source_name="FSSAI Food Products Standards and Food Additives Regulations",
    jurisdiction="India (FSSAI)",
    publication_year=2011,
    evidence_type="regulatory_standard",
    summary="Sets which additives are permitted in India, in which foods, and at what level.",
)
SWEETENERS = EvidenceCitation(
    source_name="WHO Guideline: Use of Non-Sugar Sweeteners",
    jurisdiction="Global (WHO)",
    publication_year=2023,
    evidence_type="regulatory_guideline",
    summary="Advises against using non-sugar sweeteners to control weight.",
)


def retrieve_relevant_evidence(
    product: ProductData, nutrition: NutritionFacts, additives: list[AdditiveFlag]
) -> list[EvidenceCitation]:
    text = product.ingredients_text.lower()
    numbers = {m.group(0) for f in additives if (m := re.search(r"\d{3,4}", f.code or ""))}
    checks = [
        (WHO_SUGAR, (nutrition.sugars_g or 0) >= 5 or re.search(r"\bsugar\b|syrup|maltodextrin", text)),
        (SODIUM, (nutrition.sodium_mg or 0) >= 300 or re.search(r"\bsalt\b", text)),
        (FATS, (nutrition.saturated_fat_g or 0) >= 2.5 or re.search(r"palm|hydrogenated", text)),
        (ADDITIVES, bool(numbers)),
        (SWEETENERS, bool(numbers & _SWEETENERS)),
    ]
    return [citation for citation, relevant in checks if relevant]
