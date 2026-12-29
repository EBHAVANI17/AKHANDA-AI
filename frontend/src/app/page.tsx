"use client";

import Link from "next/link";
import { Languages, ScanLine, ShieldCheck } from "lucide-react";
import { useApp } from "@/lib/app-state";

const POINTS = [
  { Icon: ScanLine, text: "home_point_1" },
  { Icon: ShieldCheck, text: "home_point_2" },
  { Icon: Languages, text: "home_point_3" },
] as const;

export default function HomePage() {
  const { t } = useApp();
  return (
    <div className="space-y-6 pt-4">
      <h1 className="text-3xl font-extrabold leading-tight text-white">{t("home_title")}</h1>
      <p className="text-lg leading-relaxed text-slate-200">{t("home_text")}</p>
      <Link href="/app" className="btn-main w-full">
        <ScanLine className="h-5 w-5" aria-hidden />
        {t("home_start")}
      </Link>
      <ul className="space-y-3">
        {POINTS.map(({ Icon, text }) => (
          <li key={text} className="card flex items-center gap-4 text-base text-slate-100">
            <Icon className="h-7 w-7 shrink-0 text-emerald-300" aria-hidden />
            {t(text)}
          </li>
        ))}
      </ul>
      <p className="text-sm leading-relaxed text-slate-400">
        {t("ai_note")}{" "}
        <Link href="/privacy" className="underline">
          {t("privacy")}
        </Link>
      </p>
    </div>
  );
}
