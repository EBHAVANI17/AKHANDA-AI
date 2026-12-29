"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, CircleAlert } from "lucide-react";
import { useApp, useTranslated, type TextKey } from "@/lib/app-state";
import type { AnalysisResponse, NutritionFacts, ProductData, Verdict } from "@/lib/types";
import { AskBox } from "./AskBox";
import { ListenButton } from "./ListenButton";
import { MedicineView } from "./MedicineView";
import { ReviewBox } from "./ReviewBox";
import { Both, English, Notice, Section } from "./ui";

const VERDICTS: Record<Verdict, { label: TextKey; style: string }> = {
  safe: { label: "verdict_safe", style: "border-emerald-400 bg-emerald-500/15 text-emerald-200" },
  moderate_caution: { label: "verdict_moderate", style: "border-amber-400 bg-amber-500/15 text-amber-200" },
  avoid_regularly: { label: "verdict_avoid", style: "border-orange-400 bg-orange-500/15 text-orange-200" },
  high_risk: { label: "verdict_high", style: "border-rose-400 bg-rose-500/15 text-rose-200" },
  insufficient_data: { label: "verdict_unknown", style: "border-slate-400 bg-slate-500/15 text-slate-100" },
};

const RISKS = {
  low: { label: "risk_low", style: "bg-emerald-500/15 text-emerald-200" },
  moderate: { label: "risk_moderate", style: "bg-amber-500/15 text-amber-200" },
  high: { label: "risk_high", style: "bg-rose-500/15 text-rose-200" },
  unrated: { label: "risk_unrated", style: "bg-slate-500/20 text-slate-200" },
} as const;

const NUTRITION: { field: keyof NutritionFacts; label: TextKey; unit: string }[] = [
  { field: "energy_kcal", label: "energy", unit: "kcal" },
  { field: "protein_g", label: "protein", unit: "g" },
  { field: "carbohydrates_g", label: "carbohydrate", unit: "g" },
  { field: "sugars_g", label: "sugar", unit: "g" },
  { field: "added_sugars_g", label: "added_sugar", unit: "g" },
  { field: "fat_g", label: "fat", unit: "g" },
  { field: "saturated_fat_g", label: "saturated_fat", unit: "g" },
  { field: "sodium_mg", label: "sodium", unit: "mg" },
  { field: "fiber_g", label: "fibre", unit: "g" },
];

interface Props {
  result: AnalysisResponse;
  photoUrl?: string | null;
  /** Left out for saved reports, which are shown as they were. */
  onCorrect?: (product: ProductData) => Promise<void>;
}

export function ReportView(props: Props) {
  const { medicine } = props.result.report;
  return medicine ? <MedicineView result={props.result} medicine={medicine} onCorrect={props.onCorrect} /> : <FoodView {...props} />;
}

function FoodView({ result, photoUrl, onCorrect }: Props) {
  const { t, profile } = useApp();
  const { product, report } = result;
  const language = profile.language;
  const origin = report.origin_and_freshness;
  const verdict = VERDICTS[report.overall_verdict];

  const texts = useMemo(
    () => [
      report.executive_summary,
      ...report.allergen_alerts,
      report.how_it_is_helpful,
      ...report.diet_pros,
      ...report.diet_cons,
      ...report.deterministic_rule_flags,
      ...report.personalized_recommendations,
      ...report.preservatives_and_additives.flatMap((a) => [a.name, a.functional_role ?? "", a.why_used_in_food ?? "", a.effect_summary]),
      report.macro_breakdown_notes,
      report.skin_and_hormonal_impact,
      report.future_health_risks,
      report.addiction_and_gut_microbiome_impact,
      ...(origin ? [origin.origin_summary, origin.freshness_note] : []),
      ...report.evidence_citations.map((c) => c.summary),
    ],
    [report, origin]
  );
  const { tr, status } = useTranslated(texts, language);

  // The prepared voice text is in the language of the scan. After a language change, read the summary instead.
  const sameLanguage = report.language === language;
  const summary = tr(report.executive_summary);

  return (
    <article className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-white">{product.product_name}</h1>
        {product.brand && <p className="text-sm text-slate-300">{product.brand}</p>}
      </header>

      <AllergyAlert alerts={report.allergen_alerts} tr={tr} />

      <section className={`flex items-center justify-between gap-4 rounded-2xl border-2 p-4 ${verdict.style}`}>
        <p className="text-xl font-bold">
          <Both k={verdict.label} />
        </p>
        {report.health_score !== null && (
          <p className="shrink-0 text-end">
            <span className="block text-xs">{t("score")}</span>
            <bdi className="text-3xl font-extrabold">
              {report.health_score}
              <span className="text-base font-semibold">/100</span>
            </bdi>
          </p>
        )}
      </section>

      <ListenButton
        text={sameLanguage ? report.voice_summary_script : summary}
        language={sameLanguage || language === "en-IN" || summary !== report.executive_summary ? language : "en-IN"}
      />
      {sameLanguage && report.closest_voice && <p className="text-xs text-slate-400">{t("close_voice")}</p>}

      {status === "working" && <Notice>{t("translating")}</Notice>}
      {status === "failed" && <Notice>{t("translate_failed")}</Notice>}
      {!report.ai_explained && report.health_score !== null && <Notice>{t("rules_only")}</Notice>}

      <p className="card text-base leading-relaxed text-slate-100">{summary}</p>

      <AllergiesNotFound items={report.allergens_not_found} />

      <section className="card space-y-4 text-sm leading-relaxed">
        <PointList title={t("good_points")} items={report.diet_pros.map(tr)} good />
        <PointList title={t("watch_points")} items={report.diet_cons.map(tr)} />
        <p className="text-slate-200">{tr(report.how_it_is_helpful)}</p>
      </section>

      <Section title={`${t("additives")} (${report.preservatives_and_additives.length})`} open>
        {report.preservatives_and_additives.length === 0 && <p>{t("no_additives")}</p>}
        <ul className="divide-y divide-slate-800">
          {report.preservatives_and_additives.map((a) => (
            <li key={a.code ?? a.name} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-white">{tr(a.name)}</h3>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${RISKS[a.risk_level].style}`}><Both k={RISKS[a.risk_level].label} /></span>
              </div>
              <p className="text-xs text-slate-400">
                <bdi>{[a.code, tr(a.name) === a.name ? null : a.name].filter(Boolean).join(" · ")}</bdi>
                {a.functional_role && ` · ${tr(a.functional_role)}`}
              </p>
              {a.why_used_in_food && (
                <p>
                  <strong className="font-semibold text-slate-300">{t("additive_use")}: </strong>
                  {tr(a.why_used_in_food)}
                </p>
              )}
              <p>
                <strong className="font-semibold text-slate-300">{t("additive_effect")}: </strong>
                {tr(a.effect_summary)}
              </p>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("nutrition")}>
        <p className="text-slate-300">
          {t(product.nutrition.basis)}
          {product.nutrition.basis === "per_serving" && product.nutrition.serving_size && ` (${product.nutrition.serving_size})`}
        </p>
        <dl className="divide-y divide-slate-800">
          {NUTRITION.map(({ field, label, unit }) => (
            <div key={field} className="flex items-baseline justify-between gap-4 py-2">
              <dt>{t(label)}</dt>
              <dd className="shrink-0 font-semibold text-white">
                {typeof product.nutrition[field] === "number" ? (
                  <bdi>
                    {product.nutrition[field]} {unit}
                  </bdi>
                ) : (
                  <span className="font-normal text-slate-400">{t("not_read")}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
        {report.ai_explained && <p>{tr(report.macro_breakdown_notes)}</p>}
      </Section>

      {report.deterministic_rule_flags.length > 0 && (
        <Section title={t("why_score")}>
          <ul className="list-disc space-y-1.5 ps-5">
            {report.deterministic_rule_flags.map((flag) => (
              <li key={flag}>{tr(flag)}</li>
            ))}
          </ul>
        </Section>
      )}

      {report.ai_explained && (
        <Section title={t("possible_effects")}>
          {(
            [
              ["effect_skin", report.skin_and_hormonal_impact],
              ["effect_future", report.future_health_risks],
              ["effect_gut", report.addiction_and_gut_microbiome_impact],
            ] as const
          ).map(([title, text]) => (
            <div key={title}>
              <h3 className="font-semibold text-white">{t(title)}</h3>
              <p>{tr(text)}</p>
            </div>
          ))}
        </Section>
      )}

      {report.personalized_recommendations.length > 0 && (
        <Section title={t("tips")} open>
          <ul className="list-disc space-y-1.5 ps-5">
            {report.personalized_recommendations.map((tip) => (
              <li key={tip}>{tr(tip)}</li>
            ))}
          </ul>
        </Section>
      )}

      {origin && (
        <Section title={t("origin")}>
          <p>{tr(origin.origin_summary)}</p>
          <p className={origin.freshness_status === "expired" ? "font-semibold text-rose-300" : ""}>{tr(origin.freshness_note)}</p>
          {report.company_intelligence?.parent_company && (
            <div className="rounded-xl bg-slate-950 p-3">
              <p>
                {report.company_intelligence.company_name} · {report.company_intelligence.parent_company}
                {report.company_intelligence.headquarters_country && ` · ${report.company_intelligence.headquarters_country}`}
              </p>
              <p className="mt-1 text-xs text-slate-400">{t("company_note")}</p>
            </div>
          )}
        </Section>
      )}

      {report.evidence_citations.length > 0 && (
        <Section title={t("sources")}>
          <ul className="space-y-2">
            {report.evidence_citations.map((c) => (
              <li key={c.source_name}>
                <bdi className="block font-semibold text-white">
                  {c.source_name} ({c.publication_year})
                </bdi>
                {tr(c.summary)}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <AskBox product={product} />
      {onCorrect && <CorrectionForm product={product} photoUrl={photoUrl} onCorrect={onCorrect} />}
      <ReviewBox product={product} />
      <p className="px-1 text-xs leading-relaxed text-slate-400">{t("ai_note")}</p>
    </article>
  );
}

export function AllergyAlert({ alerts, tr }: { alerts: string[]; tr: (text: string) => string }) {
  if (alerts.length === 0) return null;
  return (
    <section role="alert" className="space-y-2 rounded-2xl border-2 border-rose-400 bg-rose-600/25 p-4 text-rose-50">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <AlertTriangle className="h-6 w-6 shrink-0" aria-hidden />
        <Both k="allergy_warning" />
      </h2>
      <ul className="space-y-1 text-base">
        {alerts.map((alert) => (
          <li key={alert}>
            {tr(alert)}
            <English text={tr(alert) === alert ? null : alert} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AllergiesNotFound({ items }: { items: string[] }) {
  const { t, en } = useApp();
  if (items.length === 0) return null;
  return (
    <section className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-50">
      <p className="mb-1 font-semibold">{items.map((s) => foodLabel(s, t)).join(", ")}</p>
      <p>{t("allergens_missing")}</p>
      <English text={en("allergens_missing") && `${items.join(", ")}: ${en("allergens_missing")}`} />
    </section>
  );
}

function PointList({ title, items, good }: { title: string; items: string[]; good?: boolean }) {
  if (items.length === 0) return null;
  const Icon = good ? Check : CircleAlert;
  return (
    <div>
      <h2 className={`mb-1.5 text-base font-semibold ${good ? "text-emerald-300" : "text-amber-300"}`}>{title}</h2>
      <ul className="space-y-1.5">
        {items.map((item) => (
          <li key={item} className="flex gap-2">
            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${good ? "text-emerald-400" : "text-amber-400"}`} aria-hidden />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Stored values are English so the rules can match them; show the translated name when there is one. */
export const FOODS: { value: string; label: TextKey }[] = [
  { value: "peanut", label: "food_peanut" },
  { value: "tree nuts", label: "food_tree_nut" },
  { value: "milk", label: "food_milk" },
  { value: "gluten", label: "food_gluten" },
  { value: "soy", label: "food_soy" },
  { value: "egg", label: "food_egg" },
  { value: "fish", label: "food_fish" },
  { value: "shellfish", label: "food_shellfish" },
  { value: "sesame", label: "food_sesame" },
  { value: "mustard", label: "food_mustard" },
  { value: "palm oil", label: "food_palm_oil" },
  { value: "sugar", label: "food_sugar" },
];

export function foodLabel(value: string, t: (key: TextKey) => string): string {
  const known = FOODS.find((f) => f.value === value);
  return known ? t(known.label) : value;
}

function CorrectionForm({ product, photoUrl, onCorrect }: { product: ProductData; photoUrl?: string | null; onCorrect: (p: ProductData) => Promise<void> }) {
  const { t } = useApp();
  const [name, setName] = useState(product.product_name);
  const [ingredients, setIngredients] = useState(product.ingredients_text);
  const [expiry, setExpiry] = useState(product.expiry_date ?? "");
  const [basis, setBasis] = useState(product.nutrition.basis);
  const [servingSize, setServingSize] = useState(product.nutrition.serving_size_g?.toString() ?? "");
  const [facts, setFacts] = useState(() =>
    Object.fromEntries(NUTRITION.map(({ field }) => [field, product.nutrition[field]?.toString() ?? ""]))
  );
  const boxes = product.vision_segments.filter((s) => s.bbox_norm?.length === 4);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const number = (text: string) => (text.trim() === "" ? null : Number(text));
    void onCorrect({
      ...product,
      product_name: name.trim() || product.product_name,
      ingredients_text: ingredients,
      expiry_date: expiry.trim() || null,
      // Codes read earlier may be the mistake being corrected; the rules find them again in the text
      additives_tags: ingredients === product.ingredients_text ? product.additives_tags : [],
      nutrition: {
        ...product.nutrition,
        ...Object.fromEntries(NUTRITION.map(({ field }) => [field, number(facts[field])])),
        basis,
        serving_size_g: number(servingSize),
      },
    });
  };

  return (
    <Section title={t("fix_reading")}>
      <p>{t("fix_help")}</p>
      {photoUrl && (
        <div className="relative overflow-hidden rounded-xl" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl} alt="" className="w-full" />
          {boxes.map((s, i) => {
            const [x1, y1, x2, y2] = s.bbox_norm!;
            return (
              <span
                key={i}
                className="absolute rounded border-2 border-emerald-400/80"
                style={{ left: `${x1 * 100}%`, top: `${y1 * 100}%`, width: `${(x2 - x1) * 100}%`, height: `${(y2 - y1) * 100}%` }}
              />
            );
          })}
        </div>
      )}
      <form onSubmit={submit} className="space-y-3">
        <label className="block space-y-1">
          <span>{t("product_name")}</span>
          <input value={name} maxLength={300} onChange={(e) => setName(e.target.value)} className="field" />
        </label>
        <label className="block space-y-1">
          <span>{t("ingredients")}</span>
          <textarea rows={5} value={ingredients} maxLength={12000} onChange={(e) => setIngredients(e.target.value)} className="field" />
        </label>
        <label className="block space-y-1">
          <span>{t("expiry_date")}</span>
          <input value={expiry} maxLength={40} onChange={(e) => setExpiry(e.target.value)} placeholder="31/12/2026" className="field" />
        </label>
        <label className="block space-y-1">
          <span>{t("nutrition")}</span>
          <select value={basis} onChange={(e) => setBasis(e.target.value as NutritionFacts["basis"])} className="field">
            {(["per_100g", "per_100ml", "per_serving"] as const).map((b) => (
              <option key={b} value={b}>
                {t(b)}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          {basis === "per_serving" && (
            <label className="space-y-1">
              <span>{t("per_serving")} (g / ml)</span>
              <input type="number" inputMode="decimal" min="0.1" max="5000" step="any" required value={servingSize} onChange={(e) => setServingSize(e.target.value)} className="field" />
            </label>
          )}
          {NUTRITION.map(({ field, label, unit }) => (
            <label key={field} className="flex flex-col justify-end space-y-1">
              <span>
                {t(label)} ({unit})
              </span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                max="100000"
                step="any"
                value={facts[field]}
                onChange={(e) => setFacts((old) => ({ ...old, [field]: e.target.value }))}
                className="field"
              />
            </label>
          ))}
        </div>
        <button type="submit" className="btn-main w-full">
          {t("check_again")}
        </button>
      </form>
      {product.raw_ocr_text && (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-slate-300">{t("text_read")}</summary>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-950 p-3 text-xs">{product.raw_ocr_text}</pre>
        </details>
      )}
    </Section>
  );
}
