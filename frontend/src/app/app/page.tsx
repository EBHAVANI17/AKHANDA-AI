"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Barcode,
  Building2,
  Camera,
  CheckCircle2,
  Cpu,
  Eye,
  FileBarChart2,
  Loader2,
  LogOut,
  Mic,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
} from "lucide-react";
import { BarcodeCamera } from "@/components/BarcodeCamera";
import { NeonLiveFeed } from "@/components/NeonLiveFeed";
import { ProductReviewBox } from "@/components/ProductReviewBox";
import { VisionStudio } from "@/components/VisionStudio";
import {
  AnalysisResponse,
  AuthUser,
  HealthGoal,
  LANGUAGES,
  LLMProvider,
  LanguageCode,
  UserProfile,
  VoiceQAResponse,
  analyzeBarcode,
  analyzeLabelPhoto,
  analyzeManual,
  askVoiceQuestion,
  clearAuth,
  fetchVoiceAudio,
  getSavedAuth,
} from "@/lib/api";

const GOAL_OPTIONS: { id: HealthGoal; label: string }[] = [
  { id: "low_sugar", label: "Low Sugar" },
  { id: "skin_acne_sensitive", label: "Skin / Acne" },
  { id: "hormonal_pcos", label: "Hormonal / PCOS" },
  { id: "gut_preservative_sensitive", label: "Gut & Preservatives" },
  { id: "diabetes_metabolic", label: "Diabetes / Metabolic" },
  { id: "general_wellness", label: "General Health" },
];

const languageLabel = (code: LanguageCode) => LANGUAGES.find((l) => l.code === code)?.label ?? code;

const LLM_OPTIONS: { id: LLMProvider; label: string }[] = [
  { id: "sarvam", label: "Sarvam 105B (Default)" },
  { id: "groq", label: "Groq Llama 3.3 70B (Free Open-Source)" },
  { id: "ollama", label: "Ollama Local (Free Open-Source)" },
  { id: "openrouter", label: "OpenRouter Llama 3.3 (Free)" },
  { id: "neon_ai_gateway", label: "Neon AI Gateway (Branch-Scoped)" },
];

const VERDICT_STYLES: Record<string, string> = {
  safe: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
  moderate_caution: "bg-amber-500/15 text-amber-300 border-amber-500/40",
  avoid_regularly: "bg-orange-500/15 text-orange-300 border-orange-500/40",
  high_risk: "bg-rose-500/15 text-rose-300 border-rose-500/40",
  insufficient_data: "bg-slate-500/15 text-slate-300 border-slate-500/40",
};

export default function ScannerAppPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);

  const [goals, setGoals] = useState<HealthGoal[]>(["low_sugar", "skin_acne_sensitive"]);
  const [sensitivitiesText, setSensitivitiesText] = useState("potato, palm oil, refined sugar");
  const [language, setLanguage] = useState<LanguageCode>("en-IN");
  const [llmProvider, setLlmProvider] = useState<LLMProvider>("sarvam");

  const [barcode, setBarcode] = useState("");
  const [labelFile, setLabelFile] = useState<File | null>(null);
  const [labelPreviewUrl, setLabelPreviewUrl] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"report" | "vision">("report");
  const [loading, setLoading] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const [qaInput, setQaInput] = useState("");
  const [qaLoading, setQaLoading] = useState(false);
  const [qaResult, setQaResult] = useState<VoiceQAResponse | null>(null);
  const [recording, setRecording] = useState(false);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);

  useEffect(() => {
    const session = getSavedAuth();
    if (session?.user) setUser(session.user);
  }, []);

  const buildProfile = (): UserProfile => ({
    goals: goals.length ? goals : ["general_wellness"],
    sensitivities: sensitivitiesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    language,
    llm_provider: llmProvider,
  });

  const toggleGoal = (goal: HealthGoal) => {
    setGoals((prev) => (prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]));
  };

  const runBarcodeScan = async (code: string) => {
    if (!code.trim()) {
      setError("Enter or scan a barcode number first, or upload a back-label photo.");
      return;
    }
    setError(null);
    setAudioUrl(null);
    setLoading(true);
    try {
      const data = await analyzeBarcode(code.trim(), buildProfile());
      setResult(data);
      setActiveTab("report");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Barcode scan failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleLabelSelect = (file: File | null) => {
    setLabelFile(file);
    if (file) {
      setLabelPreviewUrl(URL.createObjectURL(file));
    } else {
      setLabelPreviewUrl(null);
    }
  };

  const handleLabelUpload = async () => {
    if (!labelFile) {
      setError("Select or capture a photo of the ingredients/nutrition label first.");
      return;
    }
    setError(null);
    setAudioUrl(null);
    setLoading(true);
    try {
      const data = await analyzeLabelPhoto(labelFile, buildProfile(), barcode);
      setResult(data);
      setActiveTab("report");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Label analysis failed.");
    } finally {
      setLoading(false);
    }
  };

  const handlePlayVoice = async () => {
    if (!result?.report.voice_summary_script) return;
    setTtsLoading(true);
    setError(null);
    try {
      const url = await fetchVoiceAudio(result.report.voice_summary_script, result.report.language);
      setAudioUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Voice synthesis failed.");
    } finally {
      setTtsLoading(false);
    }
  };

  const handleAskText = async () => {
    if (!result || !qaInput.trim()) return;
    setQaLoading(true);
    setError(null);
    try {
      const res = await askVoiceQuestion(result.product, buildProfile(), { questionText: qaInput });
      setQaResult(res);
      setQaInput("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Q&A failed.");
    } finally {
      setQaLoading(false);
    }
  };

  const handleToggleMic = async () => {
    if (!result) return;
    if (recording && mediaRecorder) {
      mediaRecorder.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: "audio/webm" });
        setQaLoading(true);
        try {
          const res = await askVoiceQuestion(result.product, buildProfile(), { audioBlob: blob });
          setQaResult(res);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Voice Q&A failed.");
        } finally {
          setQaLoading(false);
        }
      };
      rec.start();
      setMediaRecorder(rec);
      setRecording(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Microphone permission denied.");
    }
  };

  const company = result?.report.company_intelligence;

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      {/* Top Bar */}
      <nav className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <Link href="/" className="inline-flex items-center gap-2 text-base font-bold text-white">
          <Sparkles className="h-4 w-4 text-emerald-400" />
          Akhanda Food Scanner
        </Link>
        <div className="flex items-center gap-2.5 text-xs">
          {user ? (
            <>
              <span className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-slate-300">
                {user.name} ({user.role})
              </span>
              {user.role === "admin" && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1 rounded-xl border border-violet-500/40 bg-violet-500/10 px-3 py-1.5 font-medium text-violet-200 hover:bg-violet-500/20"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Admin Panel
                </Link>
              )}
              <button
                type="button"
                onClick={() => {
                  clearAuth();
                  setUser(null);
                  router.push("/login");
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-slate-800 px-3 py-1.5 text-slate-200 hover:bg-slate-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-xl border border-slate-700 px-3 py-1.5 font-medium text-slate-200 hover:border-slate-500"
            >
              Login / Sign Up
            </Link>
          )}
        </div>
      </nav>

      {/* Health Profile & AI Engine */}
      <section className="mb-6 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
          1. Health Profile, Voice Language &amp; AI Engine
        </h2>

        <div className="mb-4 flex flex-wrap gap-2">
          {GOAL_OPTIONS.map((g) => {
            const active = goals.includes(g.id);
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => toggleGoal(g.id)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                    : "border-slate-700 bg-slate-800/60 text-slate-400 hover:border-slate-600"
                }`}
              >
                {g.label}
              </button>
            );
          })}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">
              Allergies &amp; Sensitivities (comma-separated)
            </label>
            <input
              type="text"
              value={sensitivitiesText}
              onChange={(e) => setSensitivitiesText(e.target.value)}
              placeholder="e.g. peanut, milk, palm oil, INS 211"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-400">Summary Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-medium text-slate-400">
              <Cpu className="h-3.5 w-3.5 text-indigo-400" />
              Reasoning LLM (Sarvam or Free Open-Source)
            </label>
            <select
              value={llmProvider}
              onChange={(e) => setLlmProvider(e.target.value as LLMProvider)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
            >
              {LLM_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Scanner Inputs */}
      <section className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Barcode className="h-4 w-4 text-emerald-400" />
            Option A: Barcode Lookup (Manual or Live Camera)
          </div>
          <BarcodeCamera
            onDetected={(code) => {
              setBarcode(code);
              runBarcodeScan(code);
            }}
          />
          <input
            type="text"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
            placeholder="Or type barcode (e.g. 8901058851397)"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => runBarcodeScan(barcode)}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Barcode className="h-4 w-4" />}
            Analyze Barcode
          </button>
        </div>

        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Camera className="h-4 w-4 text-sky-400" />
            Option B: Label Photo (Vision AI Studio)
          </div>
          <p className="text-xs text-slate-400">
            Works on Rs. 1–Rs. 10 local packs or missing barcodes. Segments nutrition, ingredients, preservatives &amp;
            company info.
          </p>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => handleLabelSelect(e.target.files?.[0] || null)}
            className="block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-xs file:font-medium file:text-slate-200 hover:file:bg-slate-700"
          />
          <button
            type="button"
            disabled={loading}
            onClick={handleLabelUpload}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            Scan &amp; Segment Label
          </button>
        </div>
      </section>

      {error && (
        <div className="mb-6 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <section className="space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <button
              type="button"
              onClick={() => setActiveTab("report")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                activeTab === "report"
                  ? "bg-emerald-500 text-slate-950"
                  : "bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              <FileBarChart2 className="h-4 w-4" />
              Health &amp; Company Report
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("vision")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
                activeTab === "vision"
                  ? "bg-sky-500 text-slate-950"
                  : "bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              <Eye className="h-4 w-4" />
              Vision AI Studio ({result.product.vision_segments?.length || 0} segments)
            </button>
          </div>

          {activeTab === "vision" ? (
            <VisionStudio
              imagePreviewUrl={labelPreviewUrl}
              product={result.product}
              report={result.report}
              onReanalyze={async (corrected) => {
                setError(null);
                const updated = await analyzeManual(corrected, buildProfile());
                setResult(updated);
                setActiveTab("report");
              }}
            />
          ) : (
            <>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-slate-400">
                      Source: {result.product.source === "open_food_facts" ? "Open Food Facts" : "Sarvam Vision OCR"} ·
                      Model: {result.report.llm_provider_used}
                    </p>
                    <h2 className="text-2xl font-bold text-white">{result.product.product_name}</h2>
                    {(result.product.manufacturer_company || result.product.brand) && (
                      <p className="text-sm text-slate-400">
                        {result.product.manufacturer_company || result.product.brand}
                        {result.product.fssai_license ? ` · FSSAI: ${result.product.fssai_license}` : ""}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className="text-xs text-slate-400">Health Score</div>
                      <div className="text-2xl font-bold text-white">{result.report.health_score === null ? "Not scored" : `${result.report.health_score}/100`}</div>
                    </div>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase ${
                        VERDICT_STYLES[result.report.overall_verdict] || VERDICT_STYLES.moderate_caution
                      }`}
                    >
                      {result.report.overall_verdict.replaceAll("_", " ")}
                    </span>
                  </div>
                </div>

                {(result.report.allergen_alerts?.length ?? 0) > 0 && (
                  <div
                    role="alert"
                    className="mb-3 flex items-start gap-2 rounded-xl border border-rose-500/60 bg-rose-500/15 p-3 text-sm text-rose-100"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <div>
                      <strong>Allergy warning</strong>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs">
                        {result.report.allergen_alerts?.map((alert) => <li key={alert}>{alert}</li>)}
                      </ul>
                    </div>
                  </div>
                )}
                <p className="mb-3 text-sm leading-relaxed text-slate-200">{result.report.executive_summary}</p>
                {(result.report.allergens_not_found?.length ?? 0) > 0 && (
                  <p className="mb-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                    Not found in the text we could read: <strong>{result.report.allergens_not_found?.join(", ")}</strong>.
                    This does not mean the product is free of it. Always check the allergen statement on the pack.
                  </p>
                )}
                {result.product.source === "open_food_facts" &&
                  (!result.product.ingredients_text.trim() ||
                    (result.report.data_completeness_pct ?? 100) < 60) && (
                    <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                      <span>
                        <strong>Incomplete Open Food Facts entry detected.</strong> Crowdsourced barcode data may hide
                        synthetic dyes or preservatives — upload the <strong>back-label photo</strong> above so Sarvam
                        Vision verifies the real ingredients.
                      </span>
                    </div>
                  )}
                {result.report.data_completeness_pct !== undefined && (
                  <p className="mb-4 text-xs text-slate-400">
                    Label Data Completeness: <strong className="text-slate-200">{result.report.data_completeness_pct}%</strong>
                    {result.report.missing_nutrition_fields && result.report.missing_nutrition_fields.length > 0
                      ? ` · Missing: ${result.report.missing_nutrition_fields.join(", ")}`
                      : ""}
                    {result.report.evidence_disclaimer ? ` · ${result.report.evidence_disclaimer}` : ""}
                  </p>
                )}

                <p
                  lang={result.report.language}
                  dir="auto"
                  className="mb-4 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3 text-sm leading-relaxed text-slate-100"
                >
                  {result.report.voice_summary_script}
                </p>

                <div className="flex flex-wrap items-center gap-3 border-t border-slate-800 pt-4">
                  <button
                    type="button"
                    disabled={ttsLoading}
                    onClick={handlePlayVoice}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50"
                  >
                    {ttsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Volume2 className="h-4 w-4" />}
                    Listen in {languageLabel(result.report.language)}
                  </button>
                  {result.report.closest_voice && (
                    <span className="text-xs text-slate-400">
                      Read by the closest available voice, so the accent may differ.
                    </span>
                  )}
                  {audioUrl && <audio controls autoPlay src={audioUrl} className="h-10 max-w-full" />}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
                  <Activity className="h-4 w-4 text-emerald-400" />
                  Origin Area, Shelf-Life &amp; How This Fits Your Diet
                </h3>
                {result.report.origin_and_freshness && (
                  <div className="mb-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs">
                      <div className="mb-1 font-semibold text-slate-300">Where It&apos;s From (Origin / Area)</div>
                      <p className="text-slate-200">{result.report.origin_and_freshness.origin_summary}</p>
                    </div>
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-300">Date &amp; Freshness</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            result.report.origin_and_freshness.freshness_status === "expired"
                              ? "bg-rose-500/20 text-rose-300"
                              : result.report.origin_and_freshness.freshness_status === "expiring_soon"
                                ? "bg-amber-500/20 text-amber-300"
                                : result.report.origin_and_freshness.freshness_status === "fresh"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {result.report.origin_and_freshness.freshness_status.replaceAll("_", " ")}
                        </span>
                      </div>
                      <p className="text-slate-200">{result.report.origin_and_freshness.freshness_note}</p>
                      {(result.report.origin_and_freshness.mfg_date ||
                        result.report.origin_and_freshness.expiry_date) && (
                        <p className="mt-1 text-[11px] text-slate-400">
                          MFG: {result.report.origin_and_freshness.mfg_date || "—"} · Use By:{" "}
                          {result.report.origin_and_freshness.expiry_date || "—"}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {result.report.how_it_is_helpful && (
                  <p className="mb-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs leading-relaxed text-emerald-100">
                    <strong>How it helps:</strong> {result.report.how_it_is_helpful}
                  </p>
                )}

                {((result.report.diet_pros && result.report.diet_pros.length > 0) ||
                  (result.report.diet_cons && result.report.diet_cons.length > 0)) && (
                  <div className="mb-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-emerald-500/20 bg-slate-950 p-3.5">
                      <div className="mb-1.5 text-xs font-semibold text-emerald-300">Diet Pros (What&apos;s Good)</div>
                      <ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">
                        {(result.report.diet_pros || []).map((pro, i) => (
                          <li key={i}>{pro}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-xl border border-rose-500/20 bg-slate-950 p-3.5">
                      <div className="mb-1.5 text-xs font-semibold text-rose-300">Diet Cons (Watch Out)</div>
                      <ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">
                        {(result.report.diet_cons || []).map((con, i) => (
                          <li key={i}>{con}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                <p className="mb-3 text-sm text-slate-300">{result.report.macro_breakdown_notes}</p>
                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div className="rounded-lg bg-slate-950 p-2.5">
                    <span className="text-slate-400">Calories</span>
                    <div className="font-semibold text-white">{result.product.nutrition.energy_kcal ?? "—"} kcal</div>
                  </div>
                  <div className="rounded-lg bg-slate-950 p-2.5">
                    <span className="text-slate-400">Carbs</span>
                    <div className="font-semibold text-white">{result.product.nutrition.carbohydrates_g ?? "—"} g</div>
                  </div>
                  <div className="rounded-lg bg-slate-950 p-2.5">
                    <span className="text-slate-400">Sugars</span>
                    <div className="font-semibold text-white">{result.product.nutrition.sugars_g ?? "—"} g</div>
                  </div>
                  <div className="rounded-lg bg-slate-950 p-2.5">
                    <span className="text-slate-400">Protein</span>
                    <div className="font-semibold text-white">{result.product.nutrition.protein_g ?? "—"} g</div>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <h3 className="mb-2 text-sm font-semibold text-amber-300">Skin &amp; Hormonal Impact</h3>
                  <p className="text-xs leading-relaxed text-slate-300">{result.report.skin_and_hormonal_impact}</p>
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <h3 className="mb-2 text-sm font-semibold text-rose-300">Future Health Risks</h3>
                  <p className="text-xs leading-relaxed text-slate-300">{result.report.future_health_risks}</p>
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <h3 className="mb-2 text-sm font-semibold text-sky-300">Addiction &amp; Gut Microbiome</h3>
                  <p className="text-xs leading-relaxed text-slate-300">
                    {result.report.addiction_and_gut_microbiome_impact}
                  </p>
                </div>
              </div>

              {company && (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                      <Building2 className="h-4 w-4 text-violet-400" />
                      Company Details, Pros/Cons &amp; Global Health Reports
                    </h3>
                    <span className="rounded-full border border-violet-500/40 bg-violet-500/10 px-2.5 py-0.5 text-xs text-violet-200">
                      Transparency: {company.transparency_rating.toUpperCase()}
                    </span>
                  </div>
                  <p className="mb-4 text-xs text-slate-400">
                    Company: <strong className="text-slate-200">{company.company_name}</strong>
                    {company.parent_company ? ` · Parent: ${company.parent_company}` : ""}
                    {company.headquarters_country ? ` · HQ: ${company.headquarters_country}` : ""}
                  </p>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-xl border border-emerald-500/20 bg-slate-950 p-3.5">
                      <div className="mb-1.5 text-xs font-semibold text-emerald-300">Company Pros</div>
                      <ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">
                        {(company.pros.length ? company.pros : ["No specific pros listed."]).map((p, i) => (
                          <li key={i}>{p}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-xl border border-rose-500/20 bg-slate-950 p-3.5">
                      <div className="mb-1.5 text-xs font-semibold text-rose-300">Company Cons</div>
                      <ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">
                        {(company.cons.length ? company.cons : ["No specific cons listed."]).map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {company.notable_health_reports_and_cases.length > 0 && (
                    <div className="mt-4 rounded-xl border border-amber-500/20 bg-slate-950 p-3.5">
                      <div className="mb-1.5 text-xs font-semibold text-amber-300">
                        Global Health Reports, Regulatory Warnings &amp; Cases
                      </div>
                      <ul className="list-disc space-y-1 pl-4 text-xs text-slate-300">
                        {company.notable_health_reports_and_cases.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {result.report.preservatives_and_additives.length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                    <ShieldAlert className="h-4 w-4 text-orange-400" />
                    Chemical &amp; Additive Decoder (Why Added &amp; How It Affects You)
                  </h3>
                  <div className="space-y-2.5">
                    {result.report.preservatives_and_additives.map((a, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-800 bg-slate-950 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-white">
                              {a.name} {a.code ? `(${a.code})` : ""}
                            </span>
                            {a.functional_role && (
                              <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-200">
                                {a.functional_role}
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-xs font-semibold uppercase ${
                              a.risk_level === "high"
                                ? "text-rose-300"
                                : a.risk_level === "moderate"
                                  ? "text-amber-300"
                                  : "text-emerald-300"
                            }`}
                          >
                            {a.risk_level}
                          </span>
                        </div>
                        {a.why_used_in_food && (
                          <p className="mt-1.5 text-xs text-sky-200/90">
                            <strong className="text-sky-300">Why it&apos;s added (useful for food):</strong>{" "}
                            {a.why_used_in_food}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-slate-300">
                          <strong className="text-slate-200">How it affects your body:</strong> {a.effect_summary}
                        </p>
                        {a.source_rule && (
                          <p className="mt-1 text-[10px] text-emerald-400">Verified by: {a.source_rule}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result.report.personalized_recommendations.length > 0 && (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    Personalized Recommendations
                  </h3>
                  <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-300">
                    {result.report.personalized_recommendations.map((rec, i) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Multimodal Voice / Text Follow-Up Q&A */}
              <div className="rounded-2xl border border-indigo-500/30 bg-slate-900/70 p-5 space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-indigo-300">
                  <Mic className="h-4 w-4" />
                  Ask Follow-Up Questions About This Food (Voice or Text in {languageLabel(language)})
                </h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleToggleMic}
                    disabled={qaLoading}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      recording
                        ? "bg-rose-500 text-white"
                        : "border border-indigo-500/40 bg-indigo-500/15 text-indigo-200 hover:bg-indigo-500/25"
                    }`}
                  >
                    {recording ? <Square className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    {recording ? "Stop & Ask" : "Speak Question"}
                  </button>
                  <input
                    type="text"
                    value={qaInput}
                    onChange={(e) => setQaInput(e.target.value)}
                    placeholder="e.g. Can a diabetic or acne-prone person eat this?"
                    className="flex-1 min-w-[200px] rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={qaLoading || !qaInput.trim()}
                    onClick={handleAskText}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400 disabled:opacity-50"
                  >
                    {qaLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    Ask
                  </button>
                </div>

                {qaResult && (
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-2">
                    <div className="text-xs text-slate-400">
                      Q: <span className="text-slate-200">{qaResult.question}</span>
                    </div>
                    <p dir="auto" className="text-sm text-white">{qaResult.answer_text}</p>
                    {qaResult.audio_base64 && (
                      <audio
                        controls
                        autoPlay
                        src={`data:${qaResult.mime_type || "audio/wav"};base64,${qaResult.audio_base64}`}
                        className="h-9 max-w-full"
                      />
                    )}
                  </div>
                )}
              </div>

              <ProductReviewBox
                productName={result.product.product_name}
                barcode={result.product.barcode}
              />
            </>
          )}
        </section>
      )}
      <NeonLiveFeed />
    </main>
  );
}
