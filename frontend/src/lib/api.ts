export type HealthGoal =
  | "low_sugar"
  | "skin_acne_sensitive"
  | "hormonal_pcos"
  | "gut_preservative_sensitive"
  | "diabetes_metabolic"
  | "general_wellness";

// English plus the 22 Eighth Schedule languages. Keep in step with backend/app/services/languages.py
export const LANGUAGES = [
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "हिन्दी (Hindi)" },
  { code: "bn-IN", label: "বাংলা (Bengali)" },
  { code: "te-IN", label: "తెలుగు (Telugu)" },
  { code: "mr-IN", label: "मराठी (Marathi)" },
  { code: "ta-IN", label: "தமிழ் (Tamil)" },
  { code: "ur-IN", label: "اردو (Urdu)" },
  { code: "gu-IN", label: "ગુજરાતી (Gujarati)" },
  { code: "kn-IN", label: "ಕನ್ನಡ (Kannada)" },
  { code: "ml-IN", label: "മലയാളം (Malayalam)" },
  { code: "od-IN", label: "ଓଡ଼ିଆ (Odia)" },
  { code: "pa-IN", label: "ਪੰਜਾਬੀ (Punjabi)" },
  { code: "as-IN", label: "অসমীয়া (Assamese)" },
  { code: "mai-IN", label: "मैथिली (Maithili)" },
  { code: "sat-IN", label: "ᱥᱟᱱᱛᱟᱲᱤ (Santali)" },
  { code: "ks-IN", label: "کٲشُر (Kashmiri)" },
  { code: "ne-IN", label: "नेपाली (Nepali)" },
  { code: "sd-IN", label: "सिन्धी (Sindhi)" },
  { code: "kok-IN", label: "कोंकणी (Konkani)" },
  { code: "doi-IN", label: "डोगरी (Dogri)" },
  { code: "mni-IN", label: "ꯃꯩꯇꯩꯂꯣꯟ (Manipuri)" },
  { code: "brx-IN", label: "बर' (Bodo)" },
  { code: "sa-IN", label: "संस्कृतम् (Sanskrit)" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];
export type LLMProvider = "sarvam" | "groq" | "ollama" | "openrouter" | "neon_ai_gateway";

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: "user" | "admin";
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export interface UserProfile {
  goals: HealthGoal[];
  sensitivities: string[];
  language: LanguageCode;
  llm_provider: LLMProvider;
}

export interface NutritionFacts {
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
  source: "open_food_facts" | "sarvam_vision";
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
  risk_level: "low" | "moderate" | "high";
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

export interface CompanyHealthIntelligence {
  company_name: string;
  parent_company?: string | null;
  headquarters_country?: string | null;
  pros: string[];
  cons: string[];
  notable_health_reports_and_cases: string[];
  transparency_rating: "high" | "moderate" | "low" | "unknown";
}

export interface RiskReport {
  llm_provider_used: string;
  overall_verdict: "safe" | "moderate_caution" | "avoid_regularly" | "high_risk" | "insufficient_data";
  health_score: number | null;
  data_completeness_pct?: number;
  missing_nutrition_fields?: string[];
  evidence_disclaimer?: string;
  executive_summary: string;
  how_it_is_helpful?: string;
  diet_pros?: string[];
  diet_cons?: string[];
  origin_and_freshness?: OriginAndFreshness | null;
  macro_breakdown_notes: string;
  preservatives_and_additives: AdditiveFlag[];
  allergen_alerts?: string[];
  allergens_not_found?: string[];
  deterministic_rule_flags: string[];
  skin_and_hormonal_impact: string;
  future_health_risks: string;
  addiction_and_gut_microbiome_impact: string;
  company_intelligence?: CompanyHealthIntelligence | null;
  personalized_recommendations: string[];
  voice_summary_script: string;
  language: LanguageCode;
  closest_voice: boolean;
}

export interface AnalysisResponse {
  product: ProductData;
  report: RiskReport;
}

export interface AdminOverview {
  stats: {
    total_users: number;
    total_scans: number;
    collected_products: number;
    total_reviews?: number;
    flagged_reviews?: number;
  };
  users: { id: number; email: string; name: string; role: string; created_at: string }[];
  recent_scans: {
    id: number;
    user_email?: string;
    product_name: string;
    brand?: string;
    source: string;
    verdict: string;
    health_score: number;
    llm_provider: string;
    created_at: string;
  }[];
  collected_products: {
    id: number;
    name: string;
    price_inr?: number;
    barcode?: string;
    front_image_path?: string;
    back_image_path?: string;
    is_high_risk: boolean;
    expected_additives: string[];
    notes?: string;
    created_at: string;
  }[];
  dataset_benchmark?: {
    total_products_analyzed: number;
    avg_baseline_health_score: number;
    avg_nutrition_completeness_pct: number;
    total_rule_warnings_triggered: number;
    top_10_detected_additives: [string, number][];
  } | null;
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";
const AUTH_KEY = "akhanda_auth_session";

export function getSavedAuth(): AuthSession | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(AUTH_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function saveAuth(session: AuthSession): void {
  localStorage.setItem(AUTH_KEY, JSON.stringify(session));
}

export function clearAuth(): void {
  localStorage.removeItem(AUTH_KEY);
}

function authHeaders(): Record<string, string> {
  const session = getSavedAuth();
  return session?.token ? { Authorization: `Bearer ${session.token}` } : {};
}

export async function loginUser(email: string, password: string): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Login failed");
  }
  const data = (await res.json()) as AuthSession;
  saveAuth(data);
  return data;
}

export async function registerUser(email: string, name: string, password: string): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, name, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Registration failed");
  }
  const data = (await res.json()) as AuthSession;
  saveAuth(data);
  return data;
}

export async function analyzeBarcode(barcode: string, profile: UserProfile): Promise<AnalysisResponse> {
  const res = await fetch(`${API_BASE}/api/analyze/barcode`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ barcode, profile }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Barcode lookup failed");
  }
  return res.json();
}

export async function analyzeLabelPhoto(file: File, profile: UserProfile, barcode?: string): Promise<AnalysisResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("profile_json", JSON.stringify(profile));
  if (barcode?.trim()) {
    form.append("barcode", barcode.trim());
  }

  const res = await fetch(`${API_BASE}/api/analyze/label`, {
    method: "POST",
    headers: { ...authHeaders() },
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Label analysis failed");
  }
  return res.json();
}

export async function analyzeManual(product: ProductData, profile: UserProfile): Promise<AnalysisResponse> {
  const res = await fetch(`${API_BASE}/api/analyze/manual`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ product, profile }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Manual re-analysis failed");
  }
  return res.json();
}

export async function fetchVoiceAudio(text: string, language_code: LanguageCode): Promise<string> {
  const res = await fetch(`${API_BASE}/api/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language_code, pace: 1.0 }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "TTS synthesis failed");
  }
  const data = await res.json();
  return `data:${data.mime_type || "audio/wav"};base64,${data.audio_base64}`;
}

export interface VoiceQAResponse {
  question: string;
  answer_text: string;
  llm_provider_used: string;
  audio_base64?: string | null;
  mime_type?: string | null;
}

export async function askVoiceQuestion(
  product: ProductData,
  profile: UserProfile,
  opts: { questionText?: string; audioBlob?: Blob }
): Promise<VoiceQAResponse> {
  const form = new FormData();
  form.append("product_json", JSON.stringify(product));
  form.append("profile_json", JSON.stringify(profile));
  if (opts.questionText?.trim()) form.append("question_text", opts.questionText.trim());
  if (opts.audioBlob) form.append("audio", opts.audioBlob, "question.webm");

  const res = await fetch(`${API_BASE}/api/voice-qa`, {
    method: "POST",
    headers: { ...authHeaders() },
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Voice Q&A failed");
  }
  return res.json();
}

export interface ProductReview {
  id: number;
  product_name: string;
  barcode?: string | null;
  rating: number;
  report_accurate: boolean;
  flag_wrong_label: boolean;
  comment: string;
  created_at: string;
}

export async function submitProductReview(payload: {
  product_name: string;
  barcode?: string | null;
  rating: number;
  report_accurate: boolean;
  flag_wrong_label: boolean;
  comment: string;
}): Promise<ProductReview> {
  const res = await fetch(`${API_BASE}/api/reviews`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Failed to save review");
  }
  const data = await res.json();
  return data.review as ProductReview;
}

export async function fetchProductReviews(productName: string): Promise<ProductReview[]> {
  const res = await fetch(`${API_BASE}/api/reviews?product_name=${encodeURIComponent(productName)}`);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.reviews || []) as ProductReview[];
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const res = await fetch(`${API_BASE}/api/admin/overview`, {
    headers: { ...authHeaders() },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Failed to load admin overview");
  }
  return res.json();
}

export async function collectProductDataset(formData: FormData): Promise<void> {
  const res = await fetch(`${API_BASE}/api/admin/collect`, {
    method: "POST",
    headers: { ...authHeaders() },
    body: formData,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Failed to save product pack");
  }
}

export async function exportEvalDataset(): Promise<unknown[]> {
  const res = await fetch(`${API_BASE}/api/admin/export-eval`, {
    headers: { ...authHeaders() },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Failed to export evaluation dataset");
  }
  return res.json();
}
