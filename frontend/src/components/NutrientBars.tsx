"use client";

import { useApp, type TextKey } from "@/lib/app-state";
import { judge, per100, type Judged, type Level } from "@/lib/nutrition";
import type { NutritionFacts } from "@/lib/types";
import { Both } from "./ui";

const ROWS: { field: Judged; label: TextKey; unit: string }[] = [
  { field: "sugars_g", label: "sugar", unit: "g" },
  { field: "saturated_fat_g", label: "saturated_fat", unit: "g" },
  { field: "sodium_mg", label: "sodium", unit: "mg" },
];
const LOOK: Record<Level, { label: TextKey; text: string; bar: string }> = {
  low: { label: "risk_low", text: "text-emerald-800", bar: "bg-[#0f8f5f]" },
  moderate: { label: "risk_moderate", text: "text-amber-900", bar: "bg-[#e09a00]" },
  high: { label: "risk_high", text: "text-rose-800", bar: "bg-[#d3224f]" },
};

/** Sugar, saturated fat and salt against the low and high lines. Left out when nothing can be judged. */
export function NutrientBars({ nutrition }: { nutrition: NutritionFacts }) {
  const { t } = useApp();
  const n = per100(nutrition);
  const rows = ROWS.flatMap((row) => (typeof n?.[row.field] === "number" ? [{ ...row, value: n[row.field]!, ...judge(row.field, n[row.field]!, n.basis) }] : []));
  if (!n || rows.length === 0) return null;
  return (
    <section className="card space-y-5 sm:p-6">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{t("nutrition")}</h2>
        <p className="text-sm text-muted">{t(n.basis)}</p>
      </header>
      <ul className="grid gap-x-8 gap-y-5 md:grid-cols-3">
        {rows.map(({ field, label, unit, value, level, fill }) => (
          <li key={field} className="flex flex-col justify-end gap-2">
            <div className="flex items-end justify-between gap-3">
              <span className="min-w-0 text-sm font-medium text-body">{t(label)}</span>
              <bdi className="shrink-0 font-display text-2xl font-semibold tabular-nums">
                {value} <span className="text-sm text-muted">{unit}</span>
              </bdi>
            </div>
            <span aria-hidden className="relative block h-3 overflow-hidden rounded-full bg-[#e4e9f2]">
              <span className={`grow-x block h-full rounded-full ${LOOK[level].bar}`} style={{ width: `${Math.max(fill, 3)}%` }} />
              <span className="absolute inset-y-0 left-1/3 w-0.5 bg-white rtl:left-auto rtl:right-1/3" />
              <span className="absolute inset-y-0 left-2/3 w-0.5 bg-white rtl:left-auto rtl:right-2/3" />
            </span>
            <span className={`text-sm font-semibold ${LOOK[level].text}`}>
              <Both k={LOOK[level].label} />
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted" lang="en" dir="ltr">
        UK FSA
      </p>
    </section>
  );
}
