from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, model_validator

HealthGoal = Literal[
    "low_sugar",
    "skin_acne_sensitive",
    "hormonal_pcos",
    "gut_preservative_sensitive",
    "diabetes_metabolic",
    "general_wellness",
    "weight_loss",
    "high_blood_pressure",
    "heart_cholesterol",
    "kidney_disease",
    "pregnancy",
]
AgeGroup = Literal["child", "teen", "adult", "senior"]  # under 13, 13-17, 18-59, 60 and over

# English plus the 22 languages of the Eighth Schedule; see services/languages.py
LanguageCode = Literal[
    "en-IN", "hi-IN", "bn-IN", "te-IN", "mr-IN", "ta-IN", "ur-IN", "gu-IN",
    "kn-IN", "ml-IN", "od-IN", "pa-IN", "as-IN", "mai-IN", "sat-IN", "ks-IN",
    "ne-IN", "sd-IN", "kok-IN", "doi-IN", "mni-IN", "brx-IN", "sa-IN",
]
LLMProvider = Literal["sarvam", "groq", "ollama", "openrouter", "neon_ai_gateway"]
Verdict = Literal["safe", "moderate_caution", "avoid_regularly", "high_risk", "insufficient_data"]

Short = Annotated[str, StringConstraints(max_length=300)]
Long = Annotated[str, StringConstraints(max_length=12_000)]
Amount = Annotated[float, Field(ge=0, le=100_000, allow_inf_nan=False)]
Barcode = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^\d{8,14}$")]


class UserProfile(BaseModel):
    goals: list[HealthGoal] = Field(default_factory=lambda: ["low_sugar"], max_length=11)
    sensitivities: list[Annotated[str, StringConstraints(max_length=60)]] = Field(
        default_factory=list,
        max_length=20,
        description="e.g. ['potato', 'palm oil', 'refined sugar', 'INS 211']",
    )
    age_group: AgeGroup | None = Field(default=None, description="Who the food is for")
    language: LanguageCode = "en-IN"
    share_health_with_ai: bool = Field(
        default=False, description="Consent to send goals, age group and sensitivities to the AI provider"
    )

    def for_ai(self) -> str:
        """One line for the AI prompt. Use only when share_health_with_ai is on."""
        age = f"Food is for: {self.age_group}. " if self.age_group else ""
        goals, avoids = (", ".join(items) or "none" for items in (self.goals, self.sensitivities))
        return f"{age}User goals and health conditions: {goals}. Avoids: {avoids}."


# More than this in 100 g or 100 ml is impossible (pure fat, pure salt), so it is a typing or reading mistake
_MOST_PER_100 = {
    "energy_kcal": 905, "sodium_mg": 39_500,
    **dict.fromkeys(("carbohydrates_g", "sugars_g", "added_sugars_g", "protein_g", "fat_g", "saturated_fat_g", "fiber_g"), 100),
}


class NutritionFacts(BaseModel):
    basis: Literal["per_100g", "per_100ml", "per_serving"] = "per_100g"
    energy_kcal: Amount | None = None
    carbohydrates_g: Amount | None = None
    sugars_g: Amount | None = None
    added_sugars_g: Amount | None = None
    protein_g: Amount | None = None
    fat_g: Amount | None = None
    saturated_fat_g: Amount | None = None
    sodium_mg: Amount | None = None
    fiber_g: Amount | None = None
    serving_size: Short | None = None
    serving_size_g: float | None = Field(default=None, gt=0, le=5000)

    @model_validator(mode="after")
    def _drop_impossible(self) -> "NutritionFacts":
        if self.basis != "per_serving":
            for field, most in _MOST_PER_100.items():
                if (getattr(self, field) or 0) > most:
                    setattr(self, field, None)
        if None not in (self.energy_kcal, self.carbohydrates_g, self.protein_g, self.fat_g):
            # Food energy follows from its contents. Far less than that means the table rows were mixed up.
            contents = 4 * (self.carbohydrates_g + self.protein_g) + 9 * self.fat_g - 2 * (self.fiber_g or 0)
            if self.energy_kcal < 0.5 * contents - 10:
                for field in _MOST_PER_100:
                    setattr(self, field, None)
        return self


class VisionSegment(BaseModel):
    label: str
    category: Literal[
        "product_header",
        "nutrition_table",
        "ingredients_list",
        "preservatives_additives",
        "manufacturer_company",
        "fssai_regulatory",
        "other_text",
    ]
    extracted_text: Long
    bbox_norm: list[float] | None = Field(
        default=None,
        description="Normalized [x1, y1, x2, y2] measured by OCR; None when OCR gave no usable box",
    )


class ProductData(BaseModel):
    source: Literal["open_food_facts", "sarvam_vision", "combined"]
    kind: Literal["food", "medicine"] = "food"
    barcode: Barcode | None = None
    product_name: Short = "Unknown Packaged Food"
    brand: Short | None = None
    manufacturer_company: Short | None = None
    origin_area: Short | None = Field(
        default=None,
        description="City/state/country of manufacture or marketing, if visible on pack",
    )
    mfg_date: Short | None = Field(default=None, description="Printed manufacturing/packing date (e.g. 08/10/2026)")
    expiry_date: Short | None = Field(default=None, description="Printed Use By / Best Before date (e.g. 07/04/2027)")
    fssai_license: Short | None = None
    ingredients_text: Long = ""
    allergen_statement: Long = Field(default="", description="Declared allergens and 'may contain' traces, if known")
    additives_tags: list[Short] = Field(default_factory=list, max_length=100)
    nutrition: NutritionFacts = Field(default_factory=NutritionFacts)
    raw_ocr_text: Annotated[str, StringConstraints(max_length=40000)] | None = None
    vision_segments: list[VisionSegment] = Field(default_factory=list, max_length=200)


class AdditiveFlag(BaseModel):
    name: str
    code: str | None = None
    risk_level: Literal["low", "moderate", "high", "unrated"]
    functional_role: str | None = Field(
        default=None,
        description="Plain-English category, e.g. Preservative, Emulsifier, Food Colour, Leavening Agent",
    )
    why_used_in_food: str | None = Field(
        default=None,
        description="Why manufacturers add this chemical and how it is useful in food",
    )
    effect_summary: str
    source_rule: str | None = None


class OriginAndFreshness(BaseModel):
    origin_summary: str
    fssai_license_decoded: str | None = None
    mfg_date: str | None = None
    expiry_date: str | None = None
    freshness_status: Literal["fresh", "expiring_soon", "expired", "unknown"] = "unknown"
    days_remaining: int | None = None
    freshness_note: str


class EvidenceCitation(BaseModel):
    source_name: str
    jurisdiction: str
    publication_year: int
    evidence_type: str
    summary: str


class MedicineIngredient(BaseModel):
    name: str
    used_for: str
    caution: str


class MedicineInfo(BaseModel):
    """General knowledge only: no score, no dose and no advice to take it."""

    ingredients: list[MedicineIngredient] = Field(default_factory=list)
    prescription_only: bool = False


class RiskReport(BaseModel):
    llm_provider_used: str
    overall_verdict: Verdict
    health_score: int | None = Field(
        default=None, ge=0, le=100, description="None when the label data is too incomplete to score"
    )
    data_completeness_pct: int = Field(default=100, ge=0, le=100)
    missing_nutrition_fields: list[str] = Field(default_factory=list)
    evidence_citations: list[EvidenceCitation] = Field(default_factory=list)
    evidence_disclaimer: str = (
        "Nutritional facts are extracted from package labels/Open Food Facts. "
        "Health & risk notes are informational associations, not a medical diagnosis."
    )
    executive_summary: str
    how_it_is_helpful: str = ""
    diet_pros: list[str] = Field(default_factory=list)
    diet_cons: list[str] = Field(default_factory=list)
    origin_and_freshness: OriginAndFreshness | None = None
    macro_breakdown_notes: str
    preservatives_and_additives: list[AdditiveFlag] = Field(default_factory=list)
    allergen_alerts: list[str] = Field(
        default_factory=list, description="Declared sensitivities found on the label; forces a high_risk verdict"
    )
    allergens_not_found: list[str] = Field(
        default_factory=list, description="Declared sensitivities not seen in the text read. NOT proof of absence"
    )
    deterministic_rule_flags: list[str] = Field(default_factory=list)
    rule_version: str = ""
    ai_explained: bool = Field(default=True, description="False when only label rules were available")
    skin_and_hormonal_impact: str
    future_health_risks: str
    addiction_and_gut_microbiome_impact: str
    personalized_recommendations: list[str] = Field(default_factory=list)
    voice_summary_script: str
    language: LanguageCode = "en-IN"
    medicine: MedicineInfo | None = Field(default=None, description="Set when the pack is a medicine, not a food")
    closest_voice: bool = Field(default=False, description="True when a neighbouring language's voice reads this")


class AnalysisResponse(BaseModel):
    product: ProductData
    report: RiskReport
    scan_id: str | None = Field(default=None, description="Set when the scan was saved to the user's history")


class BarcodeAnalyzeRequest(BaseModel):
    barcode: Barcode
    profile: UserProfile = Field(default_factory=UserProfile)


class ManualAnalyzeRequest(BaseModel):
    product: ProductData
    profile: UserProfile = Field(default_factory=UserProfile)


class TTSRequest(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1500)]
    language_code: LanguageCode = "en-IN"
    pace: float = Field(default=1.0, ge=0.5, le=2.0)


class TranslateRequest(BaseModel):
    texts: list[Annotated[str, StringConstraints(max_length=1800)]] = Field(min_length=1, max_length=60)
    language: LanguageCode


class ReviewCreateRequest(BaseModel):
    product_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
    barcode: Barcode | None = None
    rating: int = Field(ge=1, le=5)
    report_accurate: bool = True
    flag_wrong_label: bool = False
    comment: Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)] = ""


class ConsentRequest(BaseModel):
    granted: bool


class Alternative(BaseModel):
    """A pack that may be a better choice than the one scanned."""

    product_name: str
    brand: str | None
    barcode: str | None
    health_score: int
    verdict: Verdict
    additives: int
    nutrition: NutritionFacts
