"use client";

import { useState } from "react";
import { Edit3, Eye, FileText, Layers, Loader2, ShieldCheck } from "lucide-react";
import { ProductData, RiskReport } from "@/lib/api";

const CATEGORY_COLORS: Record<string, string> = {
  product_header: "border-emerald-400 bg-emerald-400/15 text-emerald-200",
  nutrition_table: "border-sky-400 bg-sky-400/15 text-sky-200",
  ingredients_list: "border-amber-400 bg-amber-400/15 text-amber-200",
  preservatives_additives: "border-rose-400 bg-rose-400/15 text-rose-200",
  manufacturer_company: "border-violet-400 bg-violet-400/15 text-violet-200",
  fssai_regulatory: "border-teal-400 bg-teal-400/15 text-teal-200",
};

interface VisionStudioProps {
  imagePreviewUrl: string | null;
  product: ProductData;
  report: RiskReport;
  onReanalyze?: (corrected: ProductData) => Promise<void>;
}

export function VisionStudio({ imagePreviewUrl, product, report, onReanalyze }: VisionStudioProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [editName, setEditName] = useState(product.product_name);
  const [editIngredients, setEditIngredients] = useState(product.ingredients_text);
  const [editOrigin, setEditOrigin] = useState(product.origin_area || "");
  const [editMfgDate, setEditMfgDate] = useState(product.mfg_date || "");
  const [editExpiryDate, setEditExpiryDate] = useState(product.expiry_date || "");
  const [editSugars, setEditSugars] = useState(
    product.nutrition.sugars_g !== null && product.nutrition.sugars_g !== undefined
      ? String(product.nutrition.sugars_g)
      : ""
  );
  const [reanalyzing, setReanalyzing] = useState(false);
  const segments = product.vision_segments || [];

  const handleSaveCorrection = async () => {
    if (!onReanalyze) return;
    setReanalyzing(true);
    try {
      const updated: ProductData = {
        ...product,
        product_name: editName.trim() || product.product_name,
        ingredients_text: editIngredients.trim(),
        origin_area: editOrigin.trim() || null,
        mfg_date: editMfgDate.trim() || null,
        expiry_date: editExpiryDate.trim() || null,
        nutrition: {
          ...product.nutrition,
          sugars_g: editSugars.trim() !== "" ? Number(editSugars) : product.nutrition.sugars_g,
        },
      };
      await onReanalyze(updated);
      setEditMode(false);
    } finally {
      setReanalyzing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-base font-semibold text-white">
              <Eye className="h-4 w-4 text-sky-400" />
              Vision AI Studio — Label Segmentation &amp; Extraction
            </h3>
            <p className="text-xs text-slate-400">
              Inspect detected label regions, confidence scores, raw OCR output, and deterministic rule hits.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-xs text-slate-300">
              {segments.length} Segmented Regions
            </span>
            {onReanalyze && (
              <button
                type="button"
                onClick={() => setEditMode(!editMode)}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-200 hover:bg-amber-500/20"
              >
                <Edit3 className="h-3 w-3" />
                {editMode ? "Cancel Edit" : "Correct OCR"}
              </button>
            )}
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          {/* Left: Image with segmentation overlays */}
          <div className="relative overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
            {imagePreviewUrl ? (
              <div className="relative w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imagePreviewUrl} alt="Uploaded food label" className="h-auto w-full object-contain" />
                {segments.map((seg, idx) => {
                  const [x1 = 0.05, y1 = 0.05, x2 = 0.95, y2 = 0.25] = seg.bbox_norm || [];
                  const left = `${Math.max(0, Math.min(95, x1 * 100))}%`;
                  const top = `${Math.max(0, Math.min(95, y1 * 100))}%`;
                  const width = `${Math.max(5, Math.min(100, (x2 - x1) * 100))}%`;
                  const height = `${Math.max(5, Math.min(100, (y2 - y1) * 100))}%`;
                  const isSelected = selectedIndex === idx;
                  const style = CATEGORY_COLORS[seg.category] || CATEGORY_COLORS.ingredients_list;

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedIndex(idx)}
                      style={{ left, top, width, height }}
                      className={`absolute rounded border-2 text-left transition ${style} ${
                        isSelected ? "ring-2 ring-white" : "opacity-80 hover:opacity-100"
                      }`}
                    >
                      <span className="inline-block rounded-br bg-slate-950/90 px-1.5 py-0.5 text-[10px] font-semibold">
                        {seg.label} ({Math.round(seg.confidence * 100)}%)
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex h-64 flex-col items-center justify-center p-6 text-center text-xs text-slate-500">
                <Layers className="mb-2 h-6 w-6 text-slate-600" />
                Analyzed via Open Food Facts barcode lookup (no label photo uploaded). Upload a back-label photo to
                inspect visual bounding-box segmentation.
              </div>
            )}
          </div>

          {/* Right: Segmented regions list */}
          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            {segments.length > 0 ? (
              segments.map((seg, idx) => {
                const style = CATEGORY_COLORS[seg.category] || CATEGORY_COLORS.ingredients_list;
                return (
                  <div
                    key={idx}
                    onClick={() => setSelectedIndex(idx)}
                    className={`cursor-pointer rounded-xl border p-3 transition ${
                      selectedIndex === idx ? "border-white bg-slate-800/80" : "border-slate-800 bg-slate-950"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style}`}>
                        {seg.category.replaceAll("_", " ").toUpperCase()}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Conf: {Math.round(seg.confidence * 100)}%
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-white">{seg.label}</div>
                    <p className="mt-1 text-xs text-slate-300">{seg.extracted_text}</p>
                  </div>
                );
              })
            ) : (
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-xs text-slate-400">
                Structured fields extracted:
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>Product: {product.product_name}</li>
                  <li>Company: {product.manufacturer_company || product.brand || "Unknown"}</li>
                  <li>FSSAI: {product.fssai_license || "Not detected"}</li>
                  <li>Ingredients: {product.ingredients_text || "Not listed"}</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Human-in-the-Loop OCR Correction Panel */}
      {editMode && onReanalyze && (
        <div className="rounded-2xl border border-amber-500/30 bg-slate-900/80 p-5 space-y-3">
          <h4 className="text-sm font-semibold text-amber-300">
            Human-in-the-Loop OCR Correction (Annotation Studio)
          </h4>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Product Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Total Sugars (g / 100g)</label>
              <input
                type="number"
                step="0.1"
                value={editSugars}
                onChange={(e) => setEditSugars(e.target.value)}
                placeholder="e.g. 15.9"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Origin / Manufacturing Area</label>
              <input
                type="text"
                value={editOrigin}
                onChange={(e) => setEditOrigin(e.target.value)}
                placeholder="e.g. Bengaluru, Karnataka"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">MFG Date</label>
              <input
                type="text"
                value={editMfgDate}
                onChange={(e) => setEditMfgDate(e.target.value)}
                placeholder="DD/MM/YYYY"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Use By / Expiry Date</label>
              <input
                type="text"
                value={editExpiryDate}
                onChange={(e) => setEditExpiryDate(e.target.value)}
                placeholder="DD/MM/YYYY"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">Verified Ingredients Text</label>
            <textarea
              rows={3}
              value={editIngredients}
              onChange={(e) => setEditIngredients(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <button
            type="button"
            disabled={reanalyzing}
            onClick={handleSaveCorrection}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {reanalyzing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Re-Analyze with Corrected Data
          </button>
        </div>
      )}

      {/* Deterministic Rule Engine Audit + Raw OCR */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            Deterministic FSSAI / WHO Rule Hits
          </h4>
          {report.deterministic_rule_flags.length > 0 ? (
            <ul className="list-disc space-y-1.5 pl-4 text-xs text-slate-300">
              {report.deterministic_rule_flags.map((flag, i) => (
                <li key={i}>{flag}</li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-400">No deterministic threshold violations triggered.</p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-sky-300">
            <FileText className="h-4 w-4" />
            Raw Sarvam Vision OCR Output
          </h4>
          <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-950 p-3 text-[11px] text-slate-300">
            {product.raw_ocr_text || "No raw OCR text (product loaded from Open Food Facts)."}
          </pre>
        </div>
      </div>
    </div>
  );
}
