"use client";

import { useApp } from "@/lib/app-state";
import type { AnalysisResponse } from "@/lib/types";
import { NUTRITION, RISKS } from "./ReportView";
import { VERDICT_NAMES } from "./ScanRow";
import { Both } from "./ui";

/** The report as one plain page for paper or PDF, to take to a doctor. The facts are in English, with the user's language beside the titles. */
export function PaperReport({ result }: { result: AnalysisResponse }) {
  const { t } = useApp();
  const { product, report } = result;
  const lines = [product.brand, product.manufacturer_company, product.barcode, product.expiry_date && `${t("expiry_date")}: ${product.expiry_date}`].filter(Boolean);
  const title = "mb-1 mt-4 border-b border-black pb-1 text-sm font-semibold";
  return (
    <article className="hidden bg-white text-xs leading-snug text-black print:block">
      <p className="text-sm">Akhanda AI</p>
      <h1 className="mt-1 text-2xl font-semibold">{product.product_name}</h1>
      <p>{lines.join(" · ")}</p>
      <p className="mt-3 text-lg font-semibold">
        {report.health_score !== null && `${t("score")}: ${report.health_score}/100 · `}
        <Both k={VERDICT_NAMES[report.overall_verdict]} />
      </p>
      <p className="mt-1" lang="en" dir="ltr">
        {report.executive_summary}
      </p>
      {report.allergen_alerts.length > 0 && (
        <section>
          <h2 className={title}>
            <Both k="allergy_warning" />
          </h2>
          <ul>
            {report.allergen_alerts.map((alert) => (
              <li key={alert}>{alert}</li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid grid-cols-2 gap-6">
        <section>
          <h2 className={title}>
            {t("nutrition")} ({t(product.nutrition.basis)}
            {product.nutrition.serving_size && `, ${product.nutrition.serving_size}`})
          </h2>
          <dl>
            {NUTRITION.map(({ field, label, unit }) => (
              <div key={field} className="flex justify-between gap-3 border-b border-line py-0.5">
                <dt>
                  <Both k={label} />
                </dt>
                <dd className="shrink-0 font-semibold">{typeof product.nutrition[field] === "number" ? <bdi>{`${product.nutrition[field]} ${unit}`}</bdi> : t("not_read")}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section>
          <h2 className={title}>
            <Both k="additives" />
          </h2>
          {report.preservatives_and_additives.length === 0 && <p>{t("no_additives")}</p>}
          <ul>
            {report.preservatives_and_additives.map((a) => (
              <li key={a.code ?? a.name} className="flex justify-between gap-3 border-b border-line py-0.5">
                <bdi>{[a.name, a.code].filter(Boolean).join(", ")}</bdi>
                <span className="shrink-0 font-semibold">{t(RISKS[a.risk_level].label)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {product.ingredients_text.trim() && (
        <section>
          <h2 className={title}>
            <Both k="ingredients" />
          </h2>
          <p>{product.ingredients_text}</p>
        </section>
      )}
      <p className="mt-4">
        <Both k="ai_note" />
      </p>
    </article>
  );
}
