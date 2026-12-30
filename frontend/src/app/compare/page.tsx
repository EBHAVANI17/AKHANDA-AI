"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { AlertTriangle, Check, Scale, ScanLine } from "@/components/icons";
import { NUTRITION, RISKS } from "@/components/ReportView";
import { ScoreRing, VERDICT_NAMES } from "@/components/ScanRow";
import { Both, Busy, Notice } from "@/components/ui";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import { per100 } from "@/lib/nutrition";
import { readScan, useScans } from "@/lib/scans";
import type { AnalysisResponse, NutritionFacts } from "@/lib/types";

/** Which way is better. Energy, carbohydrate and total fat are left out: more or less can suit a person. */
const BETTER: Partial<Record<keyof NutritionFacts, "less" | "more">> = {
  sugars_g: "less",
  added_sugars_g: "less",
  saturated_fat_g: "less",
  sodium_mg: "less",
  protein_g: "more",
  fiber_g: "more",
};

export default function ComparePage() {
  return (
    <Suspense>
      <Compare />
    </Suspense>
  );
}

function Compare() {
  const { t } = useApp();
  const router = useRouter();
  const query = useSearchParams();
  const { scans, error } = useScans();
  // Without a choice in the address: the two newest packs that have a score
  const scored = scans?.filter((s) => s.health_score !== null) ?? [];
  const first = query.get("a") ?? scored.find((s) => s.id !== query.get("b"))?.id ?? "";
  const second = query.get("b") ?? scored.find((s) => s.id !== first)?.id ?? "";
  const choose = (a: string, b: string) => router.replace(`/compare?${new URLSearchParams({ a, b })}`, { scroll: false });

  return (
    <div className="enter space-y-5">
      <header className="relative isolate overflow-hidden rounded-3xl bg-leaf p-6 text-ink sm:p-9">
        <Scale className="absolute -end-6 -top-8 -z-10 h-56 w-56 text-white/40" aria-hidden />
        <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-5xl sm:leading-tight">{t("nav_compare")}</h1>
        <p className="mt-2 max-w-xl text-lg leading-relaxed">{t("compare_help")}</p>
      </header>
      {error && <Notice tone="bad">{t(error)}</Notice>}
      {!scans && !error && <Busy label={t("history_title")} />}
      {scans && scans.length < 2 && (
        <div className="card space-y-4 p-8 text-center">
          <p className="text-lg text-body">{t(scans.length ? "compare_help" : "history_empty")}</p>
          <Link href="/app" className="btn-main">
            <ScanLine className="h-5 w-5" aria-hidden />
            {t("home_start")}
          </Link>
        </div>
      )}
      {scans && scans.length >= 2 && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {([first, second] as const).map((value, i) => (
              <label key={i} className="min-w-0">
                <span className="sr-only">
                  {t("product_name")} {i + 1}
                </span>
                <select value={value} onChange={(e) => (i ? choose(first, e.target.value) : choose(e.target.value, second))} className="field truncate font-semibold">
                  {!value && <option value="">{t("not_read")}</option>}
                  {scans.map((s) => (
                    <option key={s.id} value={s.id} disabled={s.id === (i ? first : second)}>
                      {s.product_name}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          {first && second && <Pair key={`${first} ${second}`} ids={[first, second]} />}
        </>
      )}
    </div>
  );
}

function Pair({ ids }: { ids: [string, string] }) {
  const { t } = useApp();
  const [packs, setPacks] = useState<AnalysisResponse[] | null>(null);
  const [error, setError] = useState<TextKey | null>(null);
  const [a, b] = ids;
  useEffect(() => {
    let active = true;
    Promise.all([readScan(a), readScan(b)])
      .then((both) => active && setPacks(both))
      .catch((err) => active && setError(errorKey(err) === "error_barcode" ? "error_general" : errorKey(err)));
    return () => {
      active = false;
    };
  }, [a, b]);

  if (error) return <Notice tone="bad">{t(error)}</Notice>;
  if (!packs) return <Busy label={t("nav_compare")} />;
  // Medicines are never ranked
  if (packs.some((p) => p.report.medicine)) return <Notice tone="bad"><Both k="medicine_notice" /></Notice>;

  const facts = packs.map((p) => per100(p.product.nutrition));
  const sameBasis = Boolean(facts[0] && facts[0].basis === facts[1]?.basis);
  const rows = NUTRITION.map(({ field, label, unit }) => {
    const values = (sameBasis ? facts : packs.map((p) => p.product.nutrition)).map((n) => (typeof n?.[field] === "number" ? (n[field] as number) : null));
    return { label, unit, values, best: sameBasis ? bestOf(values, BETTER[field]) : null };
  });
  const counts = packs.map((p) => p.report.preservatives_and_additives.length);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {packs.map(({ product, report }, i) => (
          <Link key={i} href={`/history?scan=${ids[i]}`} className="card flex min-w-0 flex-col items-center gap-3 text-center transition hover:shadow-lift sm:p-7">
            <ScoreRing score={report.health_score} verdict={report.overall_verdict} className="h-24 w-24 text-3xl sm:h-32 sm:w-32 sm:text-5xl" />
            <h2 className="w-full text-lg font-semibold leading-snug sm:text-2xl sm:leading-snug">{product.product_name}</h2>
            <p className="text-sm font-medium text-body">
              <Both k={VERDICT_NAMES[report.overall_verdict]} />
            </p>
            {report.allergen_alerts.length > 0 && (
              <p className="mt-auto flex items-center gap-2 rounded-xl bg-rose-100 px-3 py-2 text-start text-sm font-bold text-rose-900">
                <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />
                <Both k="allergy_warning" />
              </p>
            )}
          </Link>
        ))}
      </div>

      <section className="card p-0">
        <h2 className="px-5 pt-5 text-lg font-semibold sm:px-7">{t("nutrition")}</h2>
        {sameBasis && <p className="px-5 text-sm text-muted sm:px-7">{t(facts[0]!.basis)}</p>}
        <dl className="mt-3 divide-y divide-line">
          <Row label={t("additives")} cells={counts.map(String)} best={bestOf(counts, "less")} />
          {rows.map(({ label, unit, values, best }) => (
            <Row key={label} label={t(label)} cells={values.map((v) => (v === null ? null : `${v} ${unit}`))} best={best} />
          ))}
        </dl>
        {!sameBasis && (
          <div className="grid grid-cols-2 border-t border-line p-4 text-center text-sm text-muted">
            {packs.map((p, i) => (
              <span key={i}>{t(p.product.nutrition.basis)}</span>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {packs.map(({ report }, i) => (
          <section key={i} className="card min-w-0 space-y-3 p-4 sm:p-5">
            <h2 className="font-semibold">{t("additives")}</h2>
            {report.preservatives_and_additives.length === 0 && <p className="text-sm text-body">{t("no_additives")}</p>}
            <ul className="flex flex-wrap gap-2">
              {report.preservatives_and_additives.map((x) => (
                <li key={x.code ?? x.name} title={x.name} className={`rounded-lg px-2.5 py-1 text-sm font-semibold ${RISKS[x.risk_level].style}`}>
                  <bdi>{x.code?.split(" /")[0] ?? x.name}</bdi>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="px-1 text-xs leading-relaxed text-muted">{t("ai_note")}</p>
    </div>
  );
}

function bestOf(values: (number | null)[], better?: "less" | "more"): number | null {
  const [x, y] = values;
  if (!better || x === null || y === null || x === y) return null;
  return x < y === (better === "less") ? 0 : 1;
}

function Row({ label, cells, best }: { label: string; cells: (string | null)[]; best: number | null }) {
  const { t } = useApp();
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-1 px-4 py-3 sm:grid-cols-[1fr_1fr_1fr] sm:items-center sm:px-7">
      <dt className="col-span-2 text-center text-sm font-medium text-muted sm:order-2 sm:col-span-1">{label}</dt>
      {cells.map((cell, i) => (
        <dd key={i} className={`flex items-center justify-center gap-1.5 rounded-xl py-1.5 text-center font-display text-lg font-semibold tabular-nums ${i ? "sm:order-3" : "sm:order-1"} ${best === i ? "bg-emerald-50 text-emerald-800" : cell ? "text-ink" : "text-sm font-normal text-muted"}`}>
          <bdi>{cell ?? t("not_read")}</bdi>
          {best === i && <Check className="h-4 w-4 shrink-0" role="img" aria-label={t("good_points")} />}
        </dd>
      ))}
    </div>
  );
}
