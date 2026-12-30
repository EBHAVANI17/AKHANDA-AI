"use client";

import { useEffect, useState } from "react";
import { fetchAlternatives } from "@/lib/api";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import type { Alternative, ProductData } from "@/lib/types";
import { Loader2 } from "./icons";
import { foodLabel } from "./ReportView";
import { ScoreRing } from "./ScanRow";

/** Packs of the same kind that score better for this person. When there are none it says so. */
export function HealthierPacks({ product }: { product: ProductData }) {
  const { t, profile } = useApp();
  const [packs, setPacks] = useState<Alternative[] | null>(null);
  const [error, setError] = useState<TextKey | null>(null);
  // Asked once for each report: the allergies of that moment go with the question
  const [asked] = useState({ product, profile });

  useEffect(() => {
    let active = true;
    fetchAlternatives(asked.product, asked.profile)
      .then((items) => active && setPacks(items))
      .catch((err) => active && setError(errorKey(err) === "error_barcode" ? "error_general" : errorKey(err)));
    return () => {
      active = false;
    };
  }, [asked]);

  return (
    <section className="card space-y-3">
      <h2 className="text-lg font-semibold">{t("swap_title")}</h2>
      {!packs && !error && <Loader2 role="status" aria-label={t("looking_up")} className="h-6 w-6 animate-spin text-brand" />}
      {error && <p className="text-body">{t(error)}</p>}
      {packs?.length === 0 && <p className="text-body">{t("swap_none")}</p>}
      {packs && packs.length > 0 && (
        <>
          <ul className="grid gap-3 md:grid-cols-3">
            {packs.map((pack) => (
              <li key={pack.barcode ?? pack.product_name} className="flex min-w-0 items-center gap-3 rounded-2xl border border-line p-3">
                <ScoreRing score={pack.health_score} verdict={pack.verdict} />
                <div className="min-w-0">
                  <p className="font-semibold leading-snug">{pack.product_name}</p>
                  {pack.brand && <p className="text-sm text-muted">{pack.brand}</p>}
                  <p className="text-sm text-body">
                    {t("additives")}: {pack.additives}
                  </p>
                  {pack.barcode && (
                    <a href={`https://world.openfoodfacts.org/product/${pack.barcode}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline underline-offset-4">
                      Open Food Facts
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {asked.profile.sensitivities.length > 0 && (
            <p className="text-sm text-muted">
              {asked.profile.sensitivities.map((s) => foodLabel(s, t)).join(", ")}: {t("allergens_missing")}
            </p>
          )}
        </>
      )}
    </section>
  );
}
