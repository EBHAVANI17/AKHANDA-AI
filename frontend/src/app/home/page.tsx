"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, Bowl, History, Pencil, Scale, ScanLine, ShieldCheck } from "@/components/icons";
import { Person, personaOf } from "@/components/FoodArc";
import { ScoreBars, VerdictRing } from "@/components/charts";
import { AGES, CONDITIONS } from "@/components/HealthFields";
import { foodLabel } from "@/components/ReportView";
import { Expiring } from "@/components/Expiring";
import { ScanRow } from "@/components/ScanRow";
import { Busy, Notice } from "@/components/ui";
import { fetchScans } from "@/lib/api";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import type { ScanSummary } from "@/lib/types";

const QUICK = [
  { href: "/app", label: "nav_scan", Icon: ScanLine },
  { href: "/history", label: "nav_history", Icon: History },
  { href: "/today", label: "nav_today", Icon: Bowl },
  { href: "/compare", label: "nav_compare", Icon: Scale },
] as const;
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
  const last = scans?.[0];
  return (
    <div className="enter space-y-4">
      <header className="flex items-center gap-4 px-1">
        <span aria-hidden className="navy grid h-14 w-14 shrink-0 place-items-center rounded-full text-xl font-semibold uppercase text-white">
          {[...(user.name || user.email || "A")][0]}
        </span>
        <h1 className="min-w-0 text-2xl font-semibold leading-snug tracking-tight sm:text-3xl sm:leading-snug">
          {user.name ? (
            <>
              <span className="block text-base font-normal tracking-normal text-muted">{t("welcome")}, </span>
              <bdi>{user.name}</bdi>
            </>
          ) : (
            t("welcome")
          )}
        </h1>
      </header>

      <section className="panel flex items-center gap-4 p-6 sm:p-9">
        <div className="min-w-0 flex-1 space-y-5">
          {last ? (
            <Link href={`/history?scan=${last.id}`} className="block rounded-xl">
              <span className="block text-sm text-muted">{t("recent_scans")}</span>
              <span className="mt-2 block text-5xl font-semibold tabular-nums tracking-tight">
                {last.health_score ?? "?"}
                {last.health_score !== null && <span className="text-lg font-medium text-muted">/100</span>}
              </span>
              <span className="mt-2 block truncate text-lg font-medium leading-normal">{last.product_name}</span>
            </Link>
          ) : (
            <p className="text-2xl font-semibold leading-snug sm:text-3xl sm:leading-snug">{t("home_title")}</p>
          )}
          <Link href="/app" className="btn-main">
            <ScanLine className="h-5 w-5" aria-hidden />
            {t("home_start")}
          </Link>
        </div>
        <Person persona={personaOf(profile)} className="-mb-6 -me-2 hidden h-40 w-auto shrink-0 self-end min-[400px]:block sm:-mt-6 sm:h-64 sm:-mb-9" />
      </section>
      {error && <Notice tone="bad">{t(error)}</Notice>}
      {!scans && !error && <Busy label={t("recent_scans")} />}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {scans && (
            <>
              <dl className="grid grid-cols-3 divide-x divide-line rounded-3xl border border-line bg-white py-5 text-ink rtl:divide-x-reverse">
                <Count Icon={ScanLine} label={t("count_scans")} value={count(scans.length)} />
                <Count Icon={AlertTriangle} label={t("count_high")} value={count(scans.filter((s) => s.verdict === "high_risk").length)} />
                <Count Icon={ShieldCheck} label={t("verdict_safe")} value={count(scans.filter((s) => s.verdict === "safe").length)} />
              </dl>
              <ul className="card grid grid-cols-4 gap-2">
                {QUICK.map(({ href, label, Icon }, i) => (
                  <li key={href}>
                    <Link href={href} className="group flex flex-col items-center gap-2 rounded-2xl text-center text-xs font-medium leading-normal sm:text-sm">
                      <span className={`grid h-14 w-14 place-items-center rounded-full transition group-hover:bg-lilac sm:h-16 sm:w-16 ${i ? "bg-mist" : "bg-lilac text-brand"}`}>
                        <Icon className="h-6 w-6" aria-hidden />
                      </span>
                      <span className="w-full">{t(label)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Expiring scans={scans} />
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
            {profile.sensitivities.length > 0 && (
              <Link href="/card" className="btn-main w-full">
                <ShieldCheck className="h-5 w-5" aria-hidden />
                {t("card_title")}
              </Link>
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

function Count({ Icon, label, value }: { Icon: typeof ScanLine; label: string; value: number | string }) {
  return (
    <div className="flex min-w-0 flex-col justify-between gap-2 px-3 sm:px-5">
      <dt className="text-xs font-medium leading-normal sm:text-sm">{label}</dt>
      <dd className="flex items-end justify-between gap-1 text-3xl font-semibold tabular-nums tracking-tight sm:text-4xl">
        {value}
        <span aria-hidden className="hidden h-8 w-8 place-items-center rounded-full bg-lilac text-brand min-[360px]:grid">
          <Icon className="h-4 w-4" />
        </span>
      </dd>
    </div>
  );
}
