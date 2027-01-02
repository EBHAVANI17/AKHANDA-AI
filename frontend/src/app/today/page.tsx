"use client";

import Link from "next/link";
import { useState } from "react";
import { ScanLine, Trash2 } from "@/components/icons";
import { Expiring } from "@/components/Expiring";
import { Food } from "@/components/FoodArc";
import { useApp } from "@/lib/app-state";
import { DAILY, sameDay } from "@/lib/daily";
import { removeEaten, useEaten } from "@/lib/phone-scans";
import { useScans } from "@/lib/scans";

export default function TodayPage() {
  const { t } = useApp();
  const { scans } = useScans();
  const [now] = useState(() => Date.now());
  const eaten = useEaten().filter((e) => sameDay(e.at, now));

  return (
    <div className="enter mx-auto max-w-4xl space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{t("today_title")}</h1>

      <section className="sky space-y-5 p-5 sm:p-7">
        <ul className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
          {DAILY.map(({ field, label, unit, limit }) => {
            const total = eaten.reduce((sum, e) => sum + (e[field] ?? 0), 0);
            const partial = eaten.some((e) => e[field] === null);
            const percent = Math.round((total / limit) * 100);
            const over = percent >= 100;
            return (
              <li key={field} className="space-y-2">
                <div className="flex items-end justify-between gap-3">
                  <span className="min-w-0 text-sm font-medium text-body">{t(label)}</span>
                  <bdi dir="ltr" className="shrink-0 tabular-nums text-muted">
                    <span className={`font-display text-2xl font-semibold ${over ? "text-rose-700" : "text-ink"}`}>
                      {/* A label that left a value out makes the true amount larger */}
                      {partial && "≥ "}
                      {Math.round(total * 10) / 10}
                    </span>{" "}
                    / {limit} {unit}
                  </bdi>
                </div>
                <span role="progressbar" aria-label={t(label)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(percent, 100)} aria-valuetext={`${percent}%`} className="block h-2.5 overflow-hidden rounded-full bg-white/80">
                  <span className={`grow-x block h-full rounded-full ${over ? "bg-rose-600" : percent >= 75 ? "bg-amber-500" : "bg-brand"}`} style={{ width: `${Math.min(percent, 100)}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
        <p className="text-sm leading-relaxed text-body">{t("today_limit")}</p>
      </section>

      {eaten.length > 0 ? (
        <ul className="card divide-y divide-line py-2">
          {eaten.map(({ id, name, amount }) => (
            <li key={id} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1 truncate font-medium leading-normal">{name}</span>
              <bdi className="shrink-0 text-muted">{amount}</bdi>
              <button type="button" onClick={() => removeEaten(id)} aria-label={`${t("delete")}: ${name}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted hover:bg-lilac">
                <Trash2 className="h-5 w-5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card space-y-4 py-8 text-center">
          <Food name="bowl" className="mx-auto h-auto w-36" />
          <p className="text-body">{t("today_empty")}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/app" className="btn-main">
              <ScanLine className="h-5 w-5" aria-hidden />
              {t("home_start")}
            </Link>
            <Link href="/history" className="btn-soft">
              {t("see_all_scans")}
            </Link>
          </div>
        </div>
      )}
      {scans && <Expiring scans={scans} />}
    </div>
  );
}
