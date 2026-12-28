from typing import Literal, Optional
from pydantic import BaseModel, Field


HealthGoal = Literal[
    "low_sugar",
    "skin_acne_sensitive",
    "hormonal_pcos",
    "gut_preservative_sensitive",
    "diabetes_metabolic",
    "general_wellness",
]

# English plus the 22 languages of the Eighth Schedule; see services/languages.py
LanguageCode = Literal[
    "en-IN", "hi-IN", "bn-IN", "te-IN", "mr-IN", "ta-IN", "ur-IN", "gu-IN",
    "kn-IN", "ml-IN", "od-IN", "pa-IN", "as-IN", "mai-IN", "sat-IN", "ks-IN",
    "ne-IN", "sd-IN", "kok-IN", "doi-IN", "mni-IN", "brx-IN", "sa-IN",
]
LLMProvider = Literal["sarvam", "groq", "ollama", "openrouter", "neon_ai_gateway"]


class UserProfile(BaseModel):
    goals: list[HealthGoal] = Field(default_factory=lambda: ["low_sugar"])
    sensitivities: list[str] = Field(
        default_factory=list,
        description="e.g. ['potato', 'palm oil', 'refined sugar', 'INS 211']",
    )
    language: LanguageCode = "en-IN"
    llm_provider: LLMProvider = "sarvam"


class NutritionFacts(BaseModel):
    energy_kcal: Optional[float] = None
    carbohydrates_g: Optional[float] = None
    sugars_g: Optional[float] = None
    added_sugars_g: Optional[float] = None
    protein_g: Optional[float] = None
    fat_g: Optional[float] = None
    saturated_fat_g: Optional[float] = None
    sodium_mg: Optional[float] = None
    fiber_g: Optional[float] = None
    serving_size: Optional[str] = None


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
    extracted_text: str
    bbox_norm: Optional[list[float]] = Field(
        default=None,
        description="Normalized [x1, y1, x2, y2] measured by OCR; None when OCR gave no usable box",
    )


class ProductData(BaseModel):
    source: Literal["open_food_facts", "sarvam_vision"]
    barcode: Optional[str] = None
    product_name: str = "Unknown Packaged Food"
    brand: Optional[str] = None
    manufacturer_company: Optional[str] = None
    origin_area: Optional[str] = Field(
        default=None,
        description="City/state/country of manufacture or marketing, if visible on pack",
    )
    mfg_date: Optional[str] = Field(default=None, description="Printed manufacturing/packing date (e.g. 08/10/2026)")
    expiry_date: Optional[str] = Field(default=None, description="Printed Use By / Best Before date (e.g. 07/04/2027)")
    fssai_license: Optional[str] = None
    ingredients_text: str = ""
    allergen_statement: str = Field(default="", description="Declared allergens and 'may contain' traces, if known")
    additives_tags: list[str] = Field(default_factory=list)
    nutrition: NutritionFacts = Field(default_factory=NutritionFacts)
    raw_ocr_text: Optional[str] = None
    vision_segments: list[VisionSegment] = Field(default_factory=list)


class AdditiveFlag(BaseModel):
    name: str
    code: Optional[str] = None
    risk_level: Literal["low", "moderate", "high"]
    functional_role: Optional[str] = Field(
        default=None,
        description="Plain-English category, e.g. Preservative, Emulsifier, Food Colour, Leavening Agent",
    )
    why_used_in_food: Optional[str] = Field(
        default=None,
        description="Why manufacturers add this chemical and how it is useful in food",
    )
    effect_summary: str
    source_rule: Optional[str] = None


class OriginAndFreshness(BaseModel):
    origin_summary: str
    fssai_license_decoded: Optional[str] = None
    mfg_date: Optional[str] = None
    expiry_date: Optional[str] = None
    freshness_status: Literal["fresh", "expiring_soon", "expired", "unknown"] = "unknown"
    days_remaining: Optional[int] = None
    freshness_note: str


class CompanyHealthIntelligence(BaseModel):
    company_name: str
    parent_company: Optional[str] = None
    headquarters_country: Optional[str] = None
    pros: list[str] = Field(default_factory=list)
    cons: list[str] = Field(default_factory=list)
    notable_health_reports_and_cases: list[str] = Field(default_factory=list)
    transparency_rating: Literal["high", "moderate", "low", "unknown"] = "unknown"


class EvidenceCitation(BaseModel):
    source_name: str
    jurisdiction: str
    publication_year: int
    evidence_type: str
    summary: str


class RiskReport(BaseModel):
    llm_provider_used: str = "sarvam"
    overall_verdict: Literal["safe", "moderate_caution", "avoid_regularly", "high_risk", "insufficient_data"]
    health_score: Optional[int] = Field(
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
    origin_and_freshness: Optional[OriginAndFreshness] = None
    macro_breakdown_notes: str
    preservatives_and_additives: list[AdditiveFlag] = Field(default_factory=list)
    allergen_alerts: list[str] = Field(
        default_factory=list, description="Declared sensitivities found on the label; forces a high_risk verdict"
    )
    allergens_not_found: list[str] = Field(
        default_factory=list, description="Declared sensitivities not seen in the text read. NOT proof of absence"
    )
    deterministic_rule_flags: list[str] = Field(default_factory=list)
    skin_and_hormonal_impact: str
    future_health_risks: str
    addiction_and_gut_microbiome_impact: str
    company_intelligence: Optional[CompanyHealthIntelligence] = None
    personalized_recommendations: list[str] = Field(default_factory=list)
    voice_summary_script: str
    language: LanguageCode = "en-IN"
    closest_voice: bool = Field(default=False, description="True when a neighbouring language's voice reads this")


class AnalysisResponse(BaseModel):
    product: ProductData
    report: RiskReport


class BarcodeAnalyzeRequest(BaseModel):
    barcode: str
    profile: UserProfile = Field(default_factory=UserProfile)


class ManualAnalyzeRequest(BaseModel):
    product: ProductData
    profile: UserProfile = Field(default_factory=UserProfile)


class TTSRequest(BaseModel):
    text: str
    language_code: LanguageCode = "en-IN"
    pace: float = Field(default=1.0, ge=0.5, le=2.0)
