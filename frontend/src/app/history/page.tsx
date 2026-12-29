"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Trash2 } from "lucide-react";
import { ReportView } from "@/components/ReportView";
import { Busy, Notice } from "@/components/ui";
import { deleteScan, fetchScan, fetchScans } from "@/lib/api";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import type { AnalysisResponse, ScanSummary, Verdict } from "@/lib/types";

const COLOURS: Record<Verdict, string> = {
  safe: "bg-emerald-500/20 text-emerald-200",
  moderate_caution: "bg-amber-500/20 text-amber-200",
  avoid_regularly: "bg-orange-500/20 text-orange-200",
  high_risk: "bg-rose-500/20 text-rose-200",
  insufficient_data: "bg-slate-500/20 text-slate-200",
};

export default function HistoryPage() {
  const { t, user, profile } = useApp();
  const [scans, setScans] = useState<ScanSummary[] | null>(null);
  const [open, setOpen] = useState<AnalysisResponse | null>(null);
  const [error, setError] = useState<TextKey | null>(null);

  useEffect(() => {
    if (!user) return;
    fetchScans()
      .then(setScans)
      .catch((err) => setError(errorKey(err)));
  }, [user]);

  const attempt = (work: Promise<unknown>) => {
    setError(null);
    work.catch((err) => setError(errorKey(err)));
  };

  if (open) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={() => setOpen(null)} className="btn-soft">
          <ArrowLeft className="h-5 w-5 rtl:-scale-x-100" aria-hidden />
          {t("history_title")}
        </button>
        <ReportView result={open} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-white">{t("history_title")}</h1>
      {error && <Notice tone="bad">{t(error)}</Notice>}
      {user === null && (
        <div className="card space-y-3">
          <p className="text-slate-200">{t("history_sign_in")}</p>
          <Link href="/login" className="btn-main w-full">
            {t("sign_in")}
          </Link>
        </div>
      )}
      {(user === undefined || (user && !scans && !error)) && <Busy label={t("history_title")} />}
      {scans?.length === 0 && (
        <div className="card space-y-3">
          <p className="text-slate-200">{t("history_empty")}</p>
          <Link href="/app" className="btn-main w-full">
            {t("home_start")}
          </Link>
        </div>
      )}
      <ul className="space-y-2">
        {scans?.map((scan) => (
          <li key={scan.id} className="card flex items-center gap-2 p-2">
            <button type="button" onClick={() => attempt(fetchScan(scan.id).then(setOpen))} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl p-2 text-start hover:bg-slate-800">
              <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-lg font-bold ${COLOURS[scan.verdict]}`}>
                {scan.health_score ?? "?"}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-semibold text-white">{scan.product_name}</span>
                <span className="block text-xs text-slate-400">
                  {new Date(scan.created_at).toLocaleDateString(profile.language === "od-IN" ? "or-IN" : profile.language, { dateStyle: "medium" })}
                </span>
              </span>
            </button>
            <button
              type="button"
              aria-label={`${t("delete")}: ${scan.product_name}`}
              onClick={() => attempt(deleteScan(scan.id).then(() => setScans((old) => old?.filter((s) => s.id !== scan.id) ?? null)))}
              className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-slate-300 hover:bg-slate-800"
            >
              <Trash2 className="h-5 w-5" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
