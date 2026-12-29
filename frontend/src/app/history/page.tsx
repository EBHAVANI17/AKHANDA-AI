"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ArrowLeft, Trash2 } from "@/components/icons";
import { ReportView } from "@/components/ReportView";
import { ScanRow } from "@/components/ScanRow";
import { Busy, Notice } from "@/components/ui";
import { deleteScan, fetchScan, fetchScans } from "@/lib/api";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import type { AnalysisResponse, ScanSummary } from "@/lib/types";

export default function HistoryPage() {
  return (
    <Suspense>
      <History />
    </Suspense>
  );
}

function History() {
  const { t, user } = useApp();
  const wanted = useSearchParams().get("scan"); // in the address, so the phone's back button closes the report
  const [scans, setScans] = useState<ScanSummary[] | null>(null);
  const [report, setReport] = useState<{ id: string; result: AnalysisResponse } | null>(null);
  const [error, setError] = useState<TextKey | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    const work = wanted
      ? fetchScan(wanted).then((result) => active && setReport({ id: wanted, result }))
      : fetchScans().then((list) => active && setScans(list));
    work.then(() => active && setError(null)).catch((err) => active && setError(errorKey(err)));
    return () => {
      active = false;
    };
  }, [user, wanted]);

  const remove = (id: string) => {
    setError(null);
    deleteScan(id)
      .then(() => setScans((old) => old?.filter((s) => s.id !== id) ?? null))
      .catch((err) => setError(errorKey(err)));
  };

  if (user && wanted) {
    return (
      <div className="space-y-4">
        <Link href="/history" className="btn-soft">
          <ArrowLeft className="h-5 w-5 rtl:-scale-x-100" aria-hidden />
          {t("history_title")}
        </Link>
        {report?.id === wanted ? (
          <ReportView result={report.result} />
        ) : error ? (
          <Notice tone="bad">{t(error === "error_barcode" ? "error_general" : error)}</Notice>
        ) : (
          <Busy label={t("history_title")} />
        )}
      </div>
    );
  }

  return (
    <div className="enter mx-auto max-w-4xl space-y-4">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{t("history_title")}</h1>
      {error && <Notice tone="bad">{t(error)}</Notice>}
      {user === null && (
        <div className="card space-y-3">
          <p className="text-body">{t("history_sign_in")}</p>
          <Link href="/login" className="btn-main w-full">
            {t("sign_in")}
          </Link>
        </div>
      )}
      {(user === undefined || (user && !scans && !error)) && <Busy label={t("history_title")} />}
      {user && scans?.length === 0 && (
        <div className="card space-y-3">
          <p className="text-body">{t("history_empty")}</p>
          <Link href="/app" className="btn-main w-full">
            {t("home_start")}
          </Link>
        </div>
      )}
      {user && (
        <ul className="space-y-2">
          {scans?.map((scan) => (
            <ScanRow key={scan.id} scan={scan}>
              <button
                type="button"
                aria-label={`${t("delete")}: ${scan.product_name}`}
                onClick={() => remove(scan.id)}
                className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-muted hover:bg-lilac"
              >
                <Trash2 className="h-5 w-5" aria-hidden />
              </button>
            </ScanRow>
          ))}
        </ul>
      )}
    </div>
  );
}
