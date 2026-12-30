"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, BookmarkOn, Scale, ScanLine, Search, Trash2 } from "@/components/icons";
import { VERDICT_FILL } from "@/components/charts";
import { ReportView } from "@/components/ReportView";
import { SaveButton, ScanRow, VERDICT_NAMES } from "@/components/ScanRow";
import { Busy, Notice } from "@/components/ui";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import { onPhone, useSaved } from "@/lib/phone-scans";
import { readScan, useScans } from "@/lib/scans";
import type { AnalysisResponse, Verdict } from "@/lib/types";

export default function HistoryPage() {
  return (
    <Suspense>
      <History />
    </Suspense>
  );
}

function History() {
  const wanted = useSearchParams().get("scan"); // in the address, so the phone's back button closes the report
  return wanted ? <SavedReport key={wanted} id={wanted} /> : <List />;
}

function SavedReport({ id }: { id: string }) {
  const { t, user } = useApp();
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [error, setError] = useState<TextKey | null>(null);
  const allowed = Boolean(user) || onPhone(id);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    readScan(id)
      .then((found) => active && setResult({ ...found, scan_id: id }))
      .catch((err) => active && setError(errorKey(err)));
    return () => {
      active = false;
    };
  }, [id, allowed]);

  return (
    <div className="space-y-4">
      <Link href="/history" className="btn-soft">
        <ArrowLeft className="h-5 w-5 rtl:-scale-x-100" aria-hidden />
        {t("history_title")}
      </Link>
      {user === null && !allowed ? (
        <SignIn />
      ) : result ? (
        <ReportView result={result} />
      ) : error ? (
        <Notice tone="bad">{t(error === "error_barcode" ? "error_general" : error)}</Notice>
      ) : (
        <Busy label={t("history_title")} />
      )}
    </div>
  );
}

function SignIn() {
  const { t } = useApp();
  return (
    <div className="card flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-body">{t("history_sign_in")}</p>
      <Link href="/login" className="btn-main shrink-0">
        {t("sign_in")}
      </Link>
    </div>
  );
}

function List() {
  const { t, user } = useApp();
  const { scans, error, remove, someOnPhone } = useScans();
  const saved = useSaved();
  const [query, setQuery] = useState("");
  const [onlySaved, setOnlySaved] = useState(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);

  const text = query.trim().toLowerCase();
  const shown = scans?.filter(
    (s) => (!onlySaved || saved.includes(s.id)) && (!verdict || s.verdict === verdict) && `${s.product_name} ${s.brand ?? ""}`.toLowerCase().includes(text)
  );
  const verdicts = (Object.keys(VERDICT_NAMES) as Verdict[]).filter((v) => scans?.some((s) => s.verdict === v));

  return (
    <div className="enter space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">{t("history_title")}</h1>
        {scans && scans.length > 1 && (
          <Link href="/compare" className="btn-main">
            <Scale className="h-5 w-5" aria-hidden />
            {t("nav_compare")}
          </Link>
        )}
      </div>
      {error && <Notice tone="bad">{t(error)}</Notice>}
      {user === null && <SignIn />}
      {!scans && <Busy label={t("history_title")} />}
      {scans && scans.length > 0 && (
        <div className="space-y-3">
          <label className="relative block">
            <span className="sr-only">{t("search")}</span>
            <Search className="pointer-events-none absolute start-5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search")} maxLength={100} autoComplete="off" className="field min-h-14 rounded-full ps-13" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={onlySaved} onClick={() => setOnlySaved(!onlySaved)} className={`chip rounded-full ${onlySaved ? "chip-on" : ""}`}>
              <BookmarkOn className="h-4 w-4" aria-hidden />
              {t("saved")}
            </button>
            {verdicts.map((v) => (
              <button key={v} type="button" aria-pressed={verdict === v} onClick={() => setVerdict(verdict === v ? null : v)} className={`chip rounded-full ${verdict === v ? "chip-on" : ""}`}>
                <span aria-hidden className="h-2.5 w-2.5 rounded-full ring-2 ring-white" style={{ background: VERDICT_FILL[v] }} />
                {t(VERDICT_NAMES[v])}
              </button>
            ))}
          </div>
        </div>
      )}
      {scans?.length === 0 && !error && (
        <div className="card space-y-4 py-10 text-center">
          <p className="text-lg text-body">{t("history_empty")}</p>
          <Link href="/app" className="btn-main">
            <ScanLine className="h-5 w-5" aria-hidden />
            {t("home_start")}
          </Link>
        </div>
      )}
      <p role="status" className="sr-only">
        {shown ? `${t("count_scans")}: ${shown.length}` : ""}
      </p>
      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {shown?.map((scan) => (
          <ScanRow key={scan.id} scan={scan}>
            <SaveButton id={scan.id} name={scan.product_name} />
            <button type="button" aria-label={`${t("delete")}: ${scan.product_name}`} onClick={() => remove(scan.id)} className="grid h-12 w-12 shrink-0 place-items-center rounded-full text-muted hover:bg-lilac">
              <Trash2 className="h-5 w-5" aria-hidden />
            </button>
          </ScanRow>
        ))}
      </ul>
      {someOnPhone && <p className="px-1 text-sm text-muted">{t("scans_on_phone")}</p>}
    </div>
  );
}
