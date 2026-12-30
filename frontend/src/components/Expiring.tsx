"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/lib/app-state";
import { calendarFile, daysLeft } from "@/lib/daily";
import { markUsed, useUsed } from "@/lib/phone-scans";
import type { ScanSummary } from "@/lib/types";
import { Calendar, Trash2 } from "./icons";

const SOON = 30; // days
const LONG_GONE = -30;
const MOST = 5;
const BUTTON = "grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-lilac";

/** Scanned packs whose date is near or past, the nearest first. Shows nothing when there are none. */
export function Expiring({ scans }: { scans: ScanSummary[] }) {
  const { t } = useApp();
  const used = useUsed();
  const [now] = useState(() => Date.now());
  const packs = scans
    .filter((s) => typeof s.days_remaining === "number" && !used.includes(s.id))
    .map((s) => ({ ...s, left: daysLeft(s.created_at, s.days_remaining!, now) }))
    .filter((s) => s.left <= SOON && s.left >= LONG_GONE)
    .sort((a, b) => a.left - b.left)
    .slice(0, MOST);
  if (packs.length === 0) return null;

  const remind = (name: string, left: number) => {
    const url = URL.createObjectURL(calendarFile(`${t("expiry_date")}: ${name}`, left, now));
    const link = Object.assign(document.createElement("a"), { href: url, download: "akhanda.ics" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <section className="card space-y-2">
      <h2 className="text-lg font-semibold">{t("expiring_title")}</h2>
      <ul className="divide-y divide-line">
        {packs.map(({ id, product_name, left }) => (
          <li key={id} className="flex items-center gap-1 py-1.5">
            <Link href={`/history?scan=${id}`} className="min-w-0 flex-1 rounded-lg py-1">
              <span className="block truncate font-medium leading-normal">{product_name}</span>
              <span className={`block text-sm ${left < 0 ? "font-semibold text-rose-700" : left <= 7 ? "text-amber-800" : "text-muted"}`}>
                {left < 0 ? t("expired") : t("days_left").replace("{n}", String(left))}
              </span>
            </Link>
            {left > 0 && (
              <button type="button" onClick={() => remind(product_name, left)} aria-label={`${t("calendar")}: ${product_name}`} title={t("calendar")} className={BUTTON}>
                <Calendar className="h-5 w-5" aria-hidden />
              </button>
            )}
            {/* Leaves the list only; the scan itself stays in History */}
            <button type="button" onClick={() => markUsed(id)} aria-label={`${t("delete")}: ${product_name}`} title={t("delete")} className={BUTTON}>
              <Trash2 className="h-5 w-5" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
