import { getToken } from "./auth";
import type { LanguageCode } from "./languages";
import type {
  AdminOverview,
  Alternative,
  AnalysisResponse,
  AppUser,
  ProductData,
  Review,
  ScanSummary,
  UserProfile,
  VoiceQAResponse,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8010";

/** `status` 0 means the server could not be reached. Screens turn the status into text in the user's language. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

// Whether to ask the login service for a token at all. Guests skip that extra request.
let signedIn = false;
export const setSignedIn = (value: boolean) => {
  signedIn = value;
};

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (signedIn) {
    const token = await getToken().catch(() => null);
    if (token) headers.set("Authorization", `Bearer ${token}`);
  }
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(0, "No connection");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, typeof body.detail === "string" ? body.detail : "Request failed");
  }
  return res;
}

async function json<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const res = await request(path, {
    method,
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  return res.status === 204 ? (undefined as T) : res.json();
}

async function form<T>(path: string, body: FormData): Promise<T> {
  return (await request(path, { method: "POST", body })).json();
}

// --- scanning

export const analyzeBarcode = (barcode: string, profile: UserProfile) =>
  json<AnalysisResponse>("/api/analyze/barcode", "POST", { barcode, profile });

export const analyzeManual = (product: ProductData, profile: UserProfile) =>
  json<AnalysisResponse>("/api/analyze/manual", "POST", { product, profile });

/** Healthier packs of the same kind from the public food list */
export const fetchAlternatives = async (product: ProductData, profile: UserProfile) =>
  (await json<{ items: Alternative[] }>("/api/alternatives", "POST", { product: { ...product, vision_segments: [], raw_ocr_text: null }, profile })).items;

export function analyzeLabel(photo: Blob, profile: UserProfile, barcode?: string | null) {
  const body = new FormData();
  body.append("file", photo, "label.jpg");
  body.append("profile_json", JSON.stringify(profile));
  if (barcode) body.append("barcode", barcode);
  return form<AnalysisResponse>("/api/analyze/label", body);
}

export async function speak(text: string, language: LanguageCode): Promise<string> {
  const data = await json<{ audio_base64: string; mime_type: string }>("/api/tts", "POST", {
    text: text.slice(0, 1500),
    language_code: language,
  });
  return `data:${data.mime_type};base64,${data.audio_base64}`;
}

export function askQuestion(product: ProductData, profile: UserProfile, question: string | Blob) {
  const body = new FormData();
  body.append("product_json", JSON.stringify({ ...product, vision_segments: [], raw_ocr_text: null }));
  body.append("profile_json", JSON.stringify(profile));
  if (typeof question === "string") body.append("question_text", question);
  else body.append("audio", question, "question");
  return form<VoiceQAResponse>("/api/voice-qa", body);
}

const MAX_TRANSLATE_CHARS = 1800;

/** English text to its translation. Texts that could not be translated are left out. */
export async function translateTexts(texts: string[], language: LanguageCode): Promise<Map<string, string>> {
  const unique = [...new Set(texts.filter((t) => t.trim() && t.length <= MAX_TRANSLATE_CHARS))];
  const done = new Map<string, string>();
  for (let i = 0; i < unique.length; i += 60) {
    const part = unique.slice(i, i + 60);
    const data = await json<{ texts: (string | null)[] }>("/api/translate", "POST", { texts: part, language });
    part.forEach((text, j) => {
      const translated = data.texts[j];
      if (translated) done.set(text, translated);
    });
  }
  return done;
}

// --- the signed-in user

export const fetchMe = () => json<AppUser>("/api/me");
export const fetchScans = async () => (await json<{ scans: ScanSummary[] }>("/api/me/scans")).scans;
export const fetchScan = (id: string) => json<AnalysisResponse>(`/api/me/scans/${id}`);
export const deleteScan = (id: string) => json<void>(`/api/me/scans/${id}`, "DELETE");
export const recordConsent = (granted: boolean) => json<void>("/api/me/consent", "PUT", { granted });
export const exportMyData = () => json<unknown>("/api/me/export");
export const deleteMyData = () => json<void>("/api/me", "DELETE");

export const submitReview = (review: Omit<Review, "id" | "created_at"> & { barcode?: string | null }) =>
  json<{ review: Review }>("/api/reviews", "POST", review);

// --- admin

export const fetchAdminOverview = () => json<AdminOverview>("/api/admin/overview");
export const deleteReview = (id: number) => json<void>(`/api/admin/reviews/${id}`, "DELETE");
export const collectProduct = (body: FormData) => form<{ id: number }>("/api/admin/collect", body);
export const exportEvalDataset = () => json<unknown[]>("/api/admin/export-eval");
export const fetchCollectedImage = async (id: number, side: "front" | "back") =>
  URL.createObjectURL(await (await request(`/api/admin/collected/${id}/${side}`)).blob());

export function downloadJson(data: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
