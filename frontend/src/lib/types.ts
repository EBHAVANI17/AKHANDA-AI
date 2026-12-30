import type { LanguageCode } from "./languages";

export type HealthGoal =
  | "low_sugar"
  | "skin_acne_sensitive"
  | "hormonal_pcos"
  | "gut_preservative_sensitive"
  | "diabetes_metabolic"
  | "general_wellness"
  | "weight_loss"
  | "high_blood_pressure"
  | "heart_cholesterol"
  | "kidney_disease"
  | "pregnancy";
export type AgeGroup = "child" | "teen" | "adult" | "senior";

export interface UserProfile {
  goals: HealthGoal[];
  sensitivities: string[];
  /** Who the food is for */
  age_group: AgeGroup | null;
  /** True once the health questions were answered or skipped on this phone */
  health_asked: boolean;
  language: LanguageCode;
  share_health_with_ai: boolean;
}

export interface NutritionFacts {
  basis: "per_100g" | "per_100ml" | "per_serving";
  energy_kcal?: number | null;
  carbohydrates_g?: number | null;
  sugars_g?: number | null;
  added_sugars_g?: number | null;
  protein_g?: number | null;
  fat_g?: number | null;
  saturated_fat_g?: number | null;
  sodium_mg?: number | null;
  fiber_g?: number | null;
  serving_size?: string | null;
  serving_size_g?: number | null;
}

export interface VisionSegment {
  label: string;
  category:
    | "product_header"
    | "nutrition_table"
    | "ingredients_list"
    | "preservatives_additives"
    | "manufacturer_company"
    | "fssai_regulatory"
    | "other_text";
  extracted_text: string;
  bbox_norm?: number[] | null;
}

export interface ProductData {
  source: "open_food_facts" | "sarvam_vision" | "combined";
  kind?: "food" | "medicine";
  barcode?: string | null;
  product_name: string;
  brand?: string | null;
  manufacturer_company?: string | null;
  origin_area?: string | null;
  mfg_date?: string | null;
  expiry_date?: string | null;
  fssai_license?: string | null;
  ingredients_text: string;
  allergen_statement?: string;
  additives_tags: string[];
  nutrition: NutritionFacts;
  raw_ocr_text?: string | null;
  vision_segments: VisionSegment[];
}

export interface AdditiveFlag {
  name: string;
  code?: string | null;
  risk_level: "low" | "moderate" | "high" | "unrated";
  functional_role?: string | null;
  why_used_in_food?: string | null;
  effect_summary: string;
  source_rule?: string | null;
}

export interface OriginAndFreshness {
  origin_summary: string;
  fssai_license_decoded?: string | null;
  mfg_date?: string | null;
  expiry_date?: string | null;
  freshness_status: "fresh" | "expiring_soon" | "expired" | "unknown";
  days_remaining?: number | null;
  freshness_note: string;
}

export interface EvidenceCitation {
  source_name: string;
  jurisdiction: string;
  publication_year: number;
  summary: string;
}

export type Verdict = "safe" | "moderate_caution" | "avoid_regularly" | "high_risk" | "insufficient_data";

export interface MedicineInfo {
  ingredients: { name: string; used_for: string; caution: string }[];
  prescription_only: boolean;
}

export interface RiskReport {
  overall_verdict: Verdict;
  health_score: number | null;
  ai_explained: boolean;
  evidence_citations: EvidenceCitation[];
  executive_summary: string;
  how_it_is_helpful: string;
  diet_pros: string[];
  diet_cons: string[];
  origin_and_freshness: OriginAndFreshness | null;
  macro_breakdown_notes: string;
  preservatives_and_additives: AdditiveFlag[];
  allergen_alerts: string[];
  allergens_not_found: string[];
  deterministic_rule_flags: string[];
  skin_and_hormonal_impact: string;
  future_health_risks: string;
  addiction_and_gut_microbiome_impact: string;
  personalized_recommendations: string[];
  voice_summary_script: string;
  language: LanguageCode;
  closest_voice: boolean;
  /** Missing in reports saved before medicines were supported */
  medicine?: MedicineInfo | null;
}

export interface AnalysisResponse {
  product: ProductData;
  report: RiskReport;
  scan_id?: string | null;
}

export interface ScanSummary {
  id: string;
  product_name: string;
  brand: string | null;
  verdict: Verdict;
  health_score: number | null;
  created_at: string;
  /** Until the date on the pack, counted on the day of the scan */
  days_remaining?: number | null;
}

/** A pack that may be a better choice than the one scanned */
export interface Alternative {
  product_name: string;
  brand: string | null;
  barcode: string | null;
  health_score: number;
  verdict: Verdict;
  additives: number;
  nutrition: NutritionFacts;
}

export interface AppUser {
  id: string;
  /** From the login service; missing when it did not answer */
  name?: string | null;
  email: string | null;
  role: "user" | "admin";
}

export interface VoiceQAResponse {
  question: string;
  answer_text: string;
  audio_base64: string | null;
  mime_type: string | null;
}

export interface Review {
  id: number;
  product_name: string;
  rating: number;
  report_accurate: boolean;
  flag_wrong_label: boolean;
  comment: string;
  created_at: string;
}

export interface AdminOverview {
  stats: {
    total_users: number;
    new_users_7d: number;
    active_users_24h: number;
    active_users_7d: number;
    total_scans: number;
    scans_24h: number;
    collected_products: number;
    total_reviews: number;
    flagged_reviews: number;
  };
  daily_unit_cap: number;
  health_24h: { name: string; total: number; failed: number; average_ms: number; slowest_ms: number }[];
  daily_people: { day: string; accounts: number; guests: number; scans: number }[]; // newest first
  daily_units: { day: string; units: number }[];
  recent_scans: (ScanSummary & { source: string; engine: string })[];
  recent_reviews: Review[];
  collected_products: {
    id: number;
    name: string;
    price_inr: number | null;
    barcode: string | null;
    is_high_risk: boolean;
    expected_additives: string[];
    notes: string;
    images: ("front" | "back")[];
  }[];
}
