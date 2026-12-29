"use client";

import Link from "next/link";
import { useApp } from "@/lib/app-state";
import type { ScanSummary, Verdict } from "@/lib/types";

const COLOURS: Record<Verdict, string> = {
  safe: "bg-emerald-100 text-emerald-800",
  moderate_caution: "bg-amber-100 text-amber-900",
  avoid_regularly: "bg-orange-100 text-orange-900",
  high_risk: "bg-rose-100 text-rose-900",
  insufficient_data: "bg-slate-100 text-body",
};

/** One saved scan. Tapping it opens the report; `children` holds extra buttons. */
export function ScanRow({ scan, children }: { scan: ScanSummary; children?: React.ReactNode }) {
  const { profile } = useApp();
  return (
    <li className="card flex items-center gap-2 p-2 transition hover:-translate-y-0.5 hover:shadow-lift">
      <Link href={`/history?scan=${scan.id}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl p-2 text-start hover:bg-lilac">
        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl text-lg font-bold ${COLOURS[scan.verdict]}`}>
          {scan.health_score ?? "?"}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink">{scan.product_name}</span>
          <span className="block text-xs text-muted">
            {new Date(scan.created_at).toLocaleDateString(profile.language === "od-IN" ? "or-IN" : profile.language, { dateStyle: "medium" })}
          </span>
        </span>
      </Link>
      {children}
    </li>
  );
}
