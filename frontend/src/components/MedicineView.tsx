"use client";

import { useMemo } from "react";
import { AlertTriangle, RotateCcw, Stethoscope } from "lucide-react";
import { useApp, useTranslated } from "@/lib/app-state";
import type { AnalysisResponse, MedicineInfo, ProductData } from "@/lib/types";
import { ListenButton } from "./ListenButton";
import { AllergyAlert, AllergiesNotFound } from "./ReportView";
import { ReviewBox } from "./ReviewBox";
import { Both, English, Notice, Section } from "./ui";

interface Props {
  result: AnalysisResponse;
  medicine: MedicineInfo;
  onCorrect?: (product: ProductData) => Promise<void>;
}

/** Medicines get no score and no advice to take them: only general facts and "ask a doctor". */
export function MedicineView({ result, medicine, onCorrect }: Props) {
  const { t, profile } = useApp();
  const { product, report } = result;
  const language = profile.language;
  const dates = report.origin_and_freshness;
  const texts = useMemo(
    () => [
      ...report.allergen_alerts,
      ...medicine.ingredients.flatMap((i) => [i.used_for, i.caution]),
      ...(dates ? [dates.freshness_note, dates.origin_summary] : []),
    ],
    [report, medicine, dates]
  );
  const { tr, status } = useTranslated(texts, language);
  // Machine translations of medicine facts always keep the English beside them
  const both = (text: string) => (
    <>
      {tr(text)}
      <English text={tr(text) === text ? null : text} />
    </>
  );
  const sameLanguage = report.language === language;

  return (
    <article className="space-y-4">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-white">{product.product_name}</h1>
        {product.brand && product.brand !== product.product_name && <p className="text-sm text-slate-300">{product.brand}</p>}
      </header>

      <AllergyAlert alerts={report.allergen_alerts} tr={tr} />

      <section role="alert" className="flex gap-3 rounded-2xl border-2 border-amber-400 bg-amber-500/15 p-4 text-lg font-bold text-amber-100">
        <Stethoscope className="mt-1 h-6 w-6 shrink-0" aria-hidden />
        <Both k="medicine_notice" />
      </section>

      {dates?.freshness_status === "expired" && (
        <p role="alert" className="flex gap-2 rounded-2xl border-2 border-rose-400 bg-rose-600/25 p-4 font-bold text-rose-50">
          <AlertTriangle className="h-6 w-6 shrink-0" aria-hidden />
          <span>{both(dates.freshness_note)}</span>
        </p>
      )}

      <ListenButton text={sameLanguage ? report.voice_summary_script : t("medicine_notice")} language={language} />
      {sameLanguage && report.closest_voice && <p className="text-xs text-slate-400">{t("close_voice")}</p>}
      {status === "working" && <Notice>{t("translating")}</Notice>}
      {status === "failed" && <Notice>{t("translate_failed")}</Notice>}
      {medicine.prescription_only && (
        <Notice>
          <Both k="medicine_rx" />
        </Notice>
      )}

      <AllergiesNotFound items={report.allergens_not_found} />

      <Section title={t("medicine_contents")} open>
        {medicine.ingredients.length === 0 && (
          <p>
            <Both k="medicine_unknown" />
          </p>
        )}
        <ul className="divide-y divide-slate-800">
          {medicine.ingredients.map((i) => (
            <li key={i.name} className="space-y-1.5 py-3 first:pt-0 last:pb-0">
              <h3 className="text-base font-semibold text-white">
                <bdi>{i.name}</bdi>
              </h3>
              <div>
                <strong className="font-semibold text-slate-300">{t("medicine_use")}: </strong>
                {both(i.used_for)}
              </div>
              <div>
                <strong className="font-semibold text-amber-300">{t("medicine_caution")}: </strong>
                {both(i.caution)}
              </div>
            </li>
          ))}
        </ul>
        {product.ingredients_text && (
          <div className="rounded-xl bg-slate-950 p-3">
            <h3 className="font-semibold text-slate-300">{t("medicine_printed")}</h3>
            <p lang="en" dir="ltr" className="break-words">
              {product.ingredients_text}
            </p>
          </div>
        )}
        <div className="text-xs text-slate-400">
          <Both k="medicine_partial" />
        </div>
      </Section>

      {dates && (
        <Section title={t("origin")} open>
          <p>{tr(dates.origin_summary)}</p>
          <p>{both(dates.freshness_note)}</p>
        </Section>
      )}

      {onCorrect && (
        <button
          type="button"
          onClick={() =>
            void onCorrect({ ...product, kind: "food", ingredients_text: (product.raw_ocr_text || product.ingredients_text).slice(0, 12000) })
          }
          className="btn-soft w-full"
        >
          <RotateCcw className="h-5 w-5" aria-hidden />
          {t("medicine_food")}
        </button>
      )}
      <ReviewBox product={product} />
    </article>
  );
}
