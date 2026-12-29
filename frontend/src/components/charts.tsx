"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { useApp, type TextKey } from "@/lib/app-state";
import type { ScanSummary, Verdict } from "@/lib/types";
import { CountUp } from "./motion";

const EChart = dynamic(() => import("./EChart"), { ssr: false, loading: () => <div className="h-56" /> });

const NAVY = { type: "linear", x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: "#2c5cc5" }, { offset: 1, color: "#0a1739" }] };
const TOOLTIP = { backgroundColor: "#070d1f", borderWidth: 0, textStyle: { color: "#fff" }, confine: true };

/** Tooltips are HTML, and product names come from packs, so nothing in them may run as code. */
function tip(title: string, value: string) {
  const box = document.createElement("div");
  const strong = document.createElement("strong");
  strong.textContent = value;
  box.append(title, document.createElement("br"), strong);
  return box;
}

/** One colour per verdict, always shown beside its name or number, never alone. */
export const VERDICT_FILL: Record<Verdict, string> = {
  safe: "#0f8f5f",
  moderate_caution: "#c98500",
  avoid_regularly: "#dd5a12",
  high_risk: "#d3224f",
  insufficient_data: "#6b7690",
};

const VERDICT_LABELS: [Verdict, TextKey][] = [
  ["safe", "verdict_safe"],
  ["moderate_caution", "verdict_moderate"],
  ["avoid_regularly", "verdict_avoid"],
  ["high_risk", "verdict_high"],
  ["insufficient_data", "verdict_unknown"],
];

const ARC = "M 22 104 A 82 82 0 1 1 178 104"; // open at the bottom
const LENGTH = 100;

export function ScoreGauge({ score, verdict, className }: { score: number; verdict: Verdict; className?: string }) {
  return (
    <div className={`relative ${className ?? ""}`}>
      <svg viewBox="0 -13 200 134" className="block w-full" fill="none" strokeWidth="9" strokeLinecap="round" aria-hidden>
        <path d={ARC} stroke="#e4e9f2" pathLength={LENGTH} />
        <path
          d={ARC}
          stroke={VERDICT_FILL[verdict]}
          pathLength={LENGTH}
          strokeDasharray={`${Math.max(score, 0.5)} 200`}
          className="draw"
          style={{ "--length": score } as React.CSSProperties}
        />
      </svg>
      <bdi dir="ltr" className="absolute inset-x-0 bottom-1 text-center font-semibold leading-none text-ink">
        <span className="text-5xl"><CountUp value={score} /></span>
        <span className="text-lg text-muted">/100</span>
      </bdi>
    </div>
  );
}

/** The latest scores, oldest first. A bar opens its report; the same reports are linked in the list below the chart. */
export function ScoreBars({ scans }: { scans: ScanSummary[] }) {
  const { t } = useApp();
  const router = useRouter();
  const bars = useMemo(() => scans.slice(0, 7).reverse(), [scans]);
  const option = useMemo(
    () => ({
      grid: { left: 4, right: 4, top: 24, bottom: 26 },
      tooltip: { ...TOOLTIP, formatter: (p: { dataIndex: number }) => tip(bars[p.dataIndex].product_name, `${bars[p.dataIndex].health_score ?? "?"}/100`) },
      xAxis: {
        type: "category",
        data: bars.map((s) => s.product_name),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#bcc5d6" } },
        axisLabel: { color: "#586380", fontSize: 12, interval: 0, width: 84, overflow: "truncate", hideOverlap: true },
      },
      yAxis: { type: "value", max: 100, show: false },
      series: [
        {
          type: "bar",
          barMaxWidth: 34,
          barMinHeight: 3,
          cursor: "pointer",
          itemStyle: { borderRadius: [6, 6, 0, 0], color: NAVY },
          emphasis: { itemStyle: { color: "#2c5cc5" } },
          label: { show: true, position: "top", color: "#0c1428", fontWeight: 600, fontSize: 14, formatter: (p: { dataIndex: number }) => String(bars[p.dataIndex].health_score ?? "?") },
          data: bars.map((s) => s.health_score ?? 0),
          animationDelay: (i: number) => i * 70,
        },
      ],
    }),
    [bars]
  );
  return (
    <EChart
      option={option}
      label={`${t("score")}: ${bars.map((s) => `${s.product_name} ${s.health_score ?? "?"}/100`).join(", ")}`}
      className="h-60 w-full"
      onPick={(i) => router.push(`/history?scan=${bars[i].id}`)}
    />
  );
}

/** How many packs got each verdict: a ring, with names and numbers beside it. */
export function VerdictRing({ scans }: { scans: ScanSummary[] }) {
  const { t } = useApp();
  const rows = useMemo(() => VERDICT_LABELS.map(([verdict, label]) => ({ verdict, name: t(label), count: scans.filter((s) => s.verdict === verdict).length })), [scans, t]);
  const option = useMemo(
    () => ({
      tooltip: { ...TOOLTIP, formatter: (p: { name: string; value: number }) => tip(p.name, String(p.value)) },
      series: [
        {
          type: "pie",
          radius: ["66%", "92%"],
          label: { show: true, position: "center", formatter: String(scans.length), fontSize: 34, fontWeight: 600, color: "#0c1428" },
          emphasis: { scaleSize: 4, label: { show: true } },
          itemStyle: { borderColor: "#fff", borderWidth: 2, borderRadius: 4 },
          data: rows.filter((r) => r.count).map((r) => ({ name: r.name, value: r.count, itemStyle: { color: VERDICT_FILL[r.verdict] } })),
        },
      ],
    }),
    [rows, scans.length]
  );
  return (
    <>
      <EChart option={option} label={rows.map((r) => `${r.name}: ${r.count}`).join(", ")} className="mx-auto h-44 w-44" />
      <ul className="space-y-2 text-sm">
        {rows.map((r) => (
          <li key={r.verdict} className="flex items-center gap-2.5 font-medium text-body">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: VERDICT_FILL[r.verdict] }} />
            {r.name}
            <span className="ms-auto font-bold text-ink">{r.count}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Admin page: people per day, accounts and guests stacked. The table under it holds the same numbers. */
export function PeopleChart({ days }: { days: { day: string; accounts: number; guests: number }[] }) {
  const option = useMemo(() => {
    const shown = [...days].sort((a, b) => a.day.localeCompare(b.day));
    const bar = { type: "bar", stack: "people", barMaxWidth: 22 };
    const border = { borderColor: "#fff", borderWidth: 1 };
    return {
      grid: { left: 28, right: 4, top: 36, bottom: 24 },
      legend: { top: 0, left: 0, itemWidth: 12, itemHeight: 12, textStyle: { color: "#36405a" } },
      tooltip: { ...TOOLTIP, trigger: "axis", axisPointer: { type: "shadow" } },
      xAxis: {
        type: "category",
        data: shown.map((d) => new Date(d.day).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })),
        axisTick: { show: false },
        axisLine: { lineStyle: { color: "#bcc5d6" } },
        axisLabel: { color: "#586380", hideOverlap: true },
      },
      yAxis: { type: "value", minInterval: 1, axisLabel: { color: "#586380" }, splitLine: { lineStyle: { color: "#e1e6ef" } } },
      series: [
        { ...bar, name: "Accounts", itemStyle: { color: "#2c5cc5", ...border }, data: shown.map((d) => d.accounts) },
        { ...bar, name: "Guests", itemStyle: { color: "#c08400", ...border }, data: shown.map((d) => d.guests) },
      ],
    };
  }, [days]);
  return <EChart option={option} label="People per day, accounts and guests. The table below has the numbers." className="h-56 w-full" />;
}
