"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Database,
  Download,
  Loader2,
  LogOut,
  PlusCircle,
  Shield,
  Users,
} from "lucide-react";
import {
  AdminOverview,
  clearAuth,
  collectProductDataset,
  exportEvalDataset,
  fetchAdminOverview,
  getSavedAuth,
} from "@/lib/api";

export default function AdminPage() {
  const router = useRouter();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Product Image Collector Form
  const [name, setName] = useState("");
  const [priceInr, setPriceInr] = useState("");
  const [barcode, setBarcode] = useState("");
  const [isHighRisk, setIsHighRisk] = useState(true);
  const [expectedAdditives, setExpectedAdditives] = useState("");
  const [notes, setNotes] = useState("");
  const [frontImage, setFrontImage] = useState<File | null>(null);
  const [backImage, setBackImage] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminOverview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Admin access required. Login as admin@akhanda.ai.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const auth = getSavedAuth();
    if (!auth || auth.user.role !== "admin") {
      setError("Admin login required. Use admin@akhanda.ai / admin123 on the Login page.");
      setLoading(false);
      return;
    }
    loadOverview();
  }, []);

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("name", name);
      if (priceInr) fd.append("price_inr", priceInr);
      if (barcode) fd.append("barcode", barcode);
      fd.append("is_high_risk", String(isHighRisk));
      fd.append("expected_additives", expectedAdditives);
      fd.append("notes", notes);
      if (frontImage) fd.append("front_image", frontImage);
      if (backImage) fd.append("back_image", backImage);

      await collectProductDataset(fd);
      setSaveMsg(`Saved "${name}" + images to backend/data/collected_images/!`);
      setName("");
      setPriceInr("");
      setBarcode("");
      setExpectedAdditives("");
      setNotes("");
      setFrontImage(null);
      setBackImage(null);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save product.");
    } finally {
      setSaving(false);
    }
  };

  const handleExportEval = async () => {
    try {
      const items = await exportEvalDataset();
      const blob = new Blob([JSON.stringify(items, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "collected_eval_dataset.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-violet-300">
            <Shield className="h-4 w-4" />
            Admin Control &amp; Dataset Collector
          </div>
          <h1 className="text-2xl font-bold text-white">Akhanda Admin Dashboard</h1>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/app"
            className="rounded-xl border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500"
          >
            Open Scanner
          </Link>
          <button
            type="button"
            onClick={() => {
              clearAuth();
              router.push("/login");
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </header>

      {error && (
        <div className="mb-6 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
          {error}{" "}
          <Link href="/login" className="underline">
            Go to Login
          </Link>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading admin dashboard...
        </div>
      ) : (
        overview && (
          <div className="space-y-8">
            {/* KPI Cards */}
            <section className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Users className="h-4 w-4 text-emerald-400" /> Registered Users
                </div>
                <div className="mt-1 text-3xl font-bold text-white">{overview.stats.total_users}</div>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                <div className="text-xs text-slate-400">Total Food Scans</div>
                <div className="mt-1 text-3xl font-bold text-white">{overview.stats.total_scans}</div>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Database className="h-4 w-4 text-sky-400" /> Collected Product Packs
                </div>
                <div className="mt-1 text-3xl font-bold text-white">{overview.stats.collected_products}</div>
              </div>
            </section>

            {/* Dataset Benchmark Analytics */}
            {overview.dataset_benchmark && (
              <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                <h2 className="mb-3 text-base font-semibold text-white">
                  Dataset Benchmark Analytics ({overview.dataset_benchmark.total_products_analyzed} Products)
                </h2>
                <div className="mb-4 grid gap-3 text-xs sm:grid-cols-3">
                  <div className="rounded-xl bg-slate-950 p-3">
                    <span className="text-slate-400">Avg Baseline Health Score</span>
                    <div className="text-xl font-bold text-emerald-300">
                      {overview.dataset_benchmark.avg_baseline_health_score}/100
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950 p-3">
                    <span className="text-slate-400">Avg Nutrition Completeness</span>
                    <div className="text-xl font-bold text-sky-300">
                      {overview.dataset_benchmark.avg_nutrition_completeness_pct}%
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950 p-3">
                    <span className="text-slate-400">Total Rule Warnings</span>
                    <div className="text-xl font-bold text-amber-300">
                      {overview.dataset_benchmark.total_rule_warnings_triggered}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {overview.dataset_benchmark.top_10_detected_additives.map(([code, count]) => (
                    <span
                      key={code}
                      className="rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-slate-300"
                    >
                      {code}: <strong className="text-white">{count}</strong>
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* Product Image & Ground-Truth Collector */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                    <PlusCircle className="h-4 w-4 text-emerald-400" />
                    Collect Packaged Food Images (Front + Back Dataset Builder)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Upload photos of any Rs. 1 to Rs. 1Cr product to build your training &amp; evaluation dataset.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportEval}
                  className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Eval JSON (for evaluate.py)
                </button>
              </div>

              <form onSubmit={handleCollectSubmit} className="grid gap-4 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Product Name (e.g. Dairy Milk Rs. 5)"
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    step="0.5"
                    value={priceInr}
                    onChange={(e) => setPriceInr(e.target.value)}
                    placeholder="Price (Rs.)"
                    className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                  <input
                    type="text"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    placeholder="Barcode (optional)"
                    className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-slate-400">Front Pack Image</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setFrontImage(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-slate-300"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Back Label Image (Nutrition/Ingredients)</label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => setBackImage(e.target.files?.[0] || null)}
                    className="block w-full text-xs text-slate-300"
                  />
                </div>

                <input
                  type="text"
                  value={expectedAdditives}
                  onChange={(e) => setExpectedAdditives(e.target.value)}
                  placeholder="Expected Additives (comma-separated, e.g. INS 322, INS 476)"
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={isHighRisk}
                      onChange={(e) => setIsHighRisk(e.target.checked)}
                      className="h-4 w-4 accent-emerald-500"
                    />
                    Ground Truth: High Risk / Avoid Regularly
                  </label>
                </div>

                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Notes (e.g. high added sugar, palm oil, skin trigger)"
                  className="sm:col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />

                <div className="sm:col-span-2 flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                  >
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    Save Product to Dataset
                  </button>
                  {saveMsg && <span className="text-xs text-emerald-300">{saveMsg}</span>}
                </div>
              </form>
            </section>

            {/* Recent Scans & Collected Packs */}
            <section className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                <h3 className="mb-3 text-sm font-semibold text-white">Recent Scans</h3>
                <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                  {overview.recent_scans.length === 0 ? (
                    <p className="text-slate-400">No scans logged yet.</p>
                  ) : (
                    overview.recent_scans.map((s) => (
                      <div key={s.id} className="flex items-center justify-between rounded-xl bg-slate-950 p-3">
                        <div>
                          <div className="font-medium text-white">{s.product_name}</div>
                          <div className="text-slate-400">
                            {s.user_email || "Guest"} · {s.source} · {s.llm_provider}
                          </div>
                        </div>
                        <span className="font-semibold text-emerald-300">{s.verdict === "insufficient_data" ? "Not scored" : `${s.health_score}/100`}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
                <h3 className="mb-3 text-sm font-semibold text-white">Collected Dataset Packs</h3>
                <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                  {overview.collected_products.length === 0 ? (
                    <p className="text-slate-400">No product packs collected yet. Use the form above!</p>
                  ) : (
                    overview.collected_products.map((p) => (
                      <div key={p.id} className="rounded-xl bg-slate-950 p-3">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-white">
                            {p.name} {p.price_inr ? `(Rs. ${p.price_inr})` : ""}
                          </span>
                          <span className={p.is_high_risk ? "text-rose-300" : "text-emerald-300"}>
                            {p.is_high_risk ? "High Risk" : "Safe/Moderate"}
                          </span>
                        </div>
                        <div className="mt-1 text-slate-400">
                          Additives: {p.expected_additives.join(", ") || "None"} · Back:{" "}
                          {p.back_image_path || "—"}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </section>
          </div>
        )
      )}
    </main>
  );
}
