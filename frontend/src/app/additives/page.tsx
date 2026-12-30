"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { ChevronDown, Search } from "@/components/icons";
import { RISKS } from "@/components/ReportView";
import { Both, Notice } from "@/components/ui";
import additives from "@/data/additives.json";
import { useApp, useTranslated } from "@/lib/app-state";

type Additive = (typeof additives)[number];
type Risk = "high" | "moderate" | "low";
const DOTS: Record<Risk, string> = { high: "bg-[#d3224f]", moderate: "bg-[#e09a00]", low: "bg-[#0f8f5f]" };
const ABOUT = "Risk levels and wording were written for this app from public information. They have not been reviewed by a nutrition professional.";

/** Every additive the rules know. The list is in the page itself, so searching costs nothing and needs no connection. */
export default function AdditivesPage() {
  const { t, profile } = useApp();
  const [query, setQuery] = useState("");
  const [risk, setRisk] = useState<Risk | null>(null);
  const wanted = useDeferredValue(query);
  const { tr } = useTranslated([ABOUT], profile.language);

  const shown = useMemo(() => {
    const text = wanted.trim().toLowerCase();
    const number = /^(?:ins|e)?[\s.-]*(\d+[a-z]?)$/.exec(text)?.[1]; // "102", "E102" and "INS 102" are the same
    return additives.filter((a) => (!risk || a.risk === risk) && (number ? a.id.startsWith(number) : `${a.name} ${a.role}`.toLowerCase().includes(text)));
  }, [wanted, risk]);

  return (
    <div className="enter space-y-5">
      <header className="relative isolate space-y-5 overflow-hidden rounded-3xl bg-marigold p-6 text-ink sm:p-9">
        <span aria-hidden className="absolute -end-6 -top-10 -z-10 font-display text-[11rem] font-semibold leading-none whitespace-nowrap text-white/35 sm:text-[15rem]" dir="ltr">
          E{shown[0]?.id ?? "?"}
        </span>
        <div className="max-w-2xl space-y-2">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-5xl sm:leading-tight">{t("feature_additives")}</h1>
          <p className="text-lg leading-relaxed">{t("feature_additives_text")}</p>
        </div>
        <label className="relative block max-w-xl">
          <span className="sr-only">{t("search")}</span>
          <Search className="pointer-events-none absolute start-5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="INS 102, Tartrazine" maxLength={60} autoComplete="off" className="field min-h-14 rounded-full border-white ps-13 text-lg" />
        </label>
        <div className="flex flex-wrap gap-2">
          {(["high", "moderate", "low"] as const).map((r) => (
            <button key={r} type="button" aria-pressed={risk === r} onClick={() => setRisk(risk === r ? null : r)} className={`chip rounded-full ${risk === r ? "chip-on" : "border-white"}`}>
              <span aria-hidden className={`h-2.5 w-2.5 rounded-full ring-2 ring-white ${DOTS[r]}`} />
              {t(RISKS[r].label)}
              <span className="font-bold tabular-nums">{additives.filter((a) => a.risk === r).length}</span>
            </button>
          ))}
        </div>
      </header>

      <p role="status" className="px-1 text-sm font-medium text-muted">
        {t("additives")}: {shown.length}
      </p>
      <ul className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((a) => (
          <Item key={a.id} additive={a} />
        ))}
      </ul>
      <Notice>{tr(ABOUT)}</Notice>
    </div>
  );
}

function Item({ additive }: { additive: Additive }) {
  const [open, setOpen] = useState(false);
  const risk = additive.risk as Risk;
  return (
    <li>
      <details className="group card p-0 transition hover:shadow-lift" onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="flex cursor-pointer list-none items-center gap-4 rounded-3xl p-4 [&::-webkit-details-marker]:hidden">
          <span dir="ltr" className={`grid h-14 w-16 shrink-0 place-items-center rounded-2xl font-display text-lg font-semibold ${RISKS[risk].style}`}>
            {additive.id}
          </span>
          <span className="min-w-0 flex-1" lang="en">
            <span className="block font-semibold leading-snug text-ink">{additive.name}</span>
            <span className="block truncate text-sm leading-normal text-muted">{additive.role}</span>
          </span>
          <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOTS[risk]}`} />
          <ChevronDown className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        {/* Made only when opened, so that only what is read gets translated */}
        {open && <Details additive={additive} />}
      </details>
    </li>
  );
}

function Details({ additive }: { additive: Additive }) {
  const { t, profile } = useApp();
  const { tr } = useTranslated([additive.why_used, additive.effect], profile.language);
  const risk = RISKS[additive.risk as Risk];
  return (
    <div className="space-y-3 px-4 pb-5 leading-relaxed text-body">
      <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${risk.style}`}>
        <Both k={risk.label} />
      </span>
      <p>
        <strong className="block text-sm font-semibold text-muted">{t("additive_use")}</strong>
        {tr(additive.why_used)}
      </p>
      <p>
        <strong className="block text-sm font-semibold text-muted">{t("additive_effect")}</strong>
        {tr(additive.effect)}
      </p>
      <p className="text-xs text-muted">
        {t("sources")}: <bdi>{additive.source}</bdi>
      </p>
    </div>
  );
}
