"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Pencil, ScanLine } from "@/components/icons";
import { PackArt } from "@/components/art";
import { ScoreBars, VerdictRing } from "@/components/charts";
import { AGES, CONDITIONS } from "@/components/HealthFields";
import { foodLabel } from "@/components/ReportView";
import { ScanRow } from "@/components/ScanRow";
import { Busy, Notice } from "@/components/ui";
import { fetchScans } from "@/lib/api";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import type { ScanSummary } from "@/lib/types";

const LIST_LIMIT = 100; // the server sends at most this many scans

export default function UserHomePage() {
  const { t, user, profile, ready } = useApp();
  const router = useRouter();
  const ask = Boolean(user) && ready && !profile.health_asked;
  const [scans, setScans] = useState<ScanSummary[] | null>(null);
  const [error, setError] = useState<TextKey | null>(null);

  useEffect(() => {
    if (ask) router.replace("/welcome");
  }, [ask, router]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchScans()
      .then((list) => active && setScans(list))
      .catch((err) => active && setError(errorKey(err)));
    return () => {
      active = false;
    };
  }, [user]);

  if (user === undefined || !ready || ask) return <Busy label={t("nav_home")} />;
  if (user === null) {
    return (
      <div className="card mx-auto max-w-md space-y-3">
        <h1 className="text-xl font-bold text-ink">{t("my_page_sign_in")}</h1>
        <Link href="/login" className="btn-main w-full">
          {t("sign_in")}
        </Link>
        <Link href="/app" className="btn-soft w-full">
          {t("continue_guest")}
        </Link>
      </div>
    );
  }

  const health = [...AGES.filter((a) => a.id === profile.age_group), ...CONDITIONS.filter((c) => profile.goals.includes(c.id))];
  const count = (n: number) => (scans?.length === LIST_LIMIT ? `${n}+` : n);
  return (
    <div className="enter space-y-4">
      <header className="panel flex items-center gap-4 p-6 sm:p-9">
        <div className="min-w-0 flex-1 space-y-6">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl sm:leading-tight">
            {t("welcome")}
            {user.name && (
              <>
                , <bdi>{user.name}</bdi>
              </>
            )}
          </h1>
          <Link href="/app" className="btn-light">
            <ScanLine className="h-5 w-5" aria-hidden />
            {t("home_start")}
          </Link>
        </div>
        <PackArt className="hidden shrink-0 min-[400px]:block max-sm:h-36 sm:h-48" />
      </header>
      {error && <Notice tone="bad">{t(error)}</Notice>}
      {!scans && !error && <Busy label={t("recent_scans")} />}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {scans && (
            <>
              <dl className="grid grid-cols-2 gap-4">
                <Count label={t("count_scans")} value={count(scans.length)} />
                <Count label={t("count_high")} value={count(scans.filter((s) => s.verdict === "high_risk").length)} alert />
              </dl>
              {scans.length > 1 && (
                <section className="card space-y-4">
                  <h2 className="text-lg font-semibold">{t("score")}</h2>
                  <ScoreBars scans={scans} />
                </section>
              )}
              <section className="space-y-3">
                <h2 className="px-1 text-lg font-semibold">{t("recent_scans")}</h2>
                {scans.length === 0 ? (
                  <p className="card text-body">{t("history_empty")}</p>
                ) : (
                  <>
                    <ul className="space-y-3">
                      {scans.slice(0, 3).map((scan) => (
                        <ScanRow key={scan.id} scan={scan} />
                      ))}
                    </ul>
                    <Link href="/history" className="btn-soft w-full">
                      {t("see_all_scans")}
                    </Link>
                  </>
                )}
              </section>
            </>
          )}
        </div>

        <div className="space-y-4">
          {scans && scans.length > 0 && (
            <section className="card space-y-4">
              <h2 className="text-lg font-semibold">{t("count_scans")}</h2>
              <VerdictRing scans={scans} />
            </section>
          )}
          <section className="card space-y-4">
            <h2 className="text-lg font-semibold leading-tight">{t("avoid_title")}</h2>
            {profile.sensitivities.length ? (
              <ul className="flex flex-wrap gap-2">
                {profile.sensitivities.map((value) => (
                  <li key={value} className="rounded-lg bg-lilac px-3 py-1.5 text-sm font-medium text-brand-deep">
                    {foodLabel(value, t)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body">{t("avoid_none")}</p>
            )}
            {health.length > 0 && (
              <>
                <h2 className="border-t border-line pt-4 text-lg font-semibold">{t("health_title")}</h2>
                <ul className="space-y-1.5 text-body">
                  {health.map(({ id, label }) => (
                    <li key={id}>{t(label)}</li>
                  ))}
                </ul>
              </>
            )}
            <Link href="/profile" className="btn-soft w-full">
              <Pencil className="h-5 w-5" aria-hidden />
              {t("edit")}
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
}

function Count({ label, value, alert }: { label: string; value: number | string; alert?: boolean }) {
  return (
    <div className="card">
      <dt className="flex items-center gap-2 text-sm font-medium text-muted">
        <span aria-hidden className={`h-2 w-2 rounded-full ${alert ? "bg-rose-600" : "bg-brand"}`} />
        {label}
      </dt>
      <dd className="mt-2 text-4xl font-semibold tabular-nums tracking-tight">{value}</dd>
    </div>
  );
}
