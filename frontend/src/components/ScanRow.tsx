"use client";

import Link from "next/link";
import { useApp, type TextKey } from "@/lib/app-state";
import { toggleSaved, useSaved } from "@/lib/phone-scans";
import type { ScanSummary, Verdict } from "@/lib/types";
import { VERDICT_FILL } from "./charts";
import { Bookmark, BookmarkOn } from "./icons";

export const VERDICT_NAMES: Record<Verdict, TextKey> = {
  safe: "verdict_safe",
  moderate_caution: "verdict_moderate",
  avoid_regularly: "verdict_avoid",
  high_risk: "verdict_high",
  insufficient_data: "verdict_unknown",
};

/** The score in a ring that is as full as the score is high. */
export function ScoreRing({ score, verdict, className = "h-14 w-14 text-lg" }: { score: number | null; verdict: Verdict; className?: string }) {
  return (
    <span className={`relative grid shrink-0 place-items-center font-display font-semibold tabular-nums text-ink ${className}`}>
      <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="4.5" strokeLinecap="round" aria-hidden>
        <circle cx="22" cy="22" r="19" stroke="#e4e9f2" />
        {score !== null && <circle cx="22" cy="22" r="19" pathLength="100" stroke={VERDICT_FILL[verdict]} strokeDasharray={`${Math.max(score, 1)} 200`} />}
      </svg>
      {score ?? "?"}
    </span>
  );
}

export function SaveButton({ id, name, className = "" }: { id: string; name: string; className?: string }) {
  const { t } = useApp();
  const on = useSaved().includes(id);
  const Mark = on ? BookmarkOn : Bookmark;
  return (
    <button type="button" aria-pressed={on} aria-label={`${t("save")}: ${name}`} onClick={() => toggleSaved(id)} className={`grid h-12 w-12 shrink-0 place-items-center rounded-full transition hover:bg-lilac ${on ? "text-cobalt" : "text-muted"} ${className}`}>
      <Mark className="h-5 w-5" aria-hidden />
    </button>
  );
}

/** One saved scan. Tapping it opens the report; `children` holds extra buttons. */
export function ScanRow({ scan, children }: { scan: ScanSummary; children?: React.ReactNode }) {
  const { t, profile } = useApp();
  return (
    <li className="card flex items-center gap-1 p-2 transition hover:-translate-y-0.5 hover:shadow-lift">
      <Link href={`/history?scan=${scan.id}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl p-2 text-start">
        <ScoreRing score={scan.health_score} verdict={scan.verdict} />
        <span className="min-w-0">
          <span className="block truncate font-semibold leading-normal text-ink">{scan.product_name}</span>
          <span className="block truncate text-sm leading-normal" style={{ color: `color-mix(in srgb, ${VERDICT_FILL[scan.verdict]} 72%, black)` }}>
            {t(VERDICT_NAMES[scan.verdict])}
          </span>
          <span className="block text-xs text-muted">
            {new Date(scan.created_at).toLocaleDateString(profile.language === "od-IN" ? "or-IN" : profile.language, { dateStyle: "medium" })}
          </span>
        </span>
      </Link>
      {children}
    </li>
  );
}
