"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globe, History, ScanLine, UserRound } from "lucide-react";
import { useApp } from "@/lib/app-state";
import { LANGUAGES, type LanguageCode } from "@/lib/languages";

const TABS = [
  { href: "/app", label: "nav_scan", Icon: ScanLine },
  { href: "/history", label: "nav_history", Icon: History },
  { href: "/profile", label: "nav_profile", Icon: UserRound },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, updateProfile, t } = useApp();
  const path = usePathname();
  const wide = path.startsWith("/admin");

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#090d16]/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-3 px-4">
          <Link href="/" className="flex min-h-11 min-w-0 items-center gap-2 font-bold text-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon-192.png" alt="" width={32} height={32} className="rounded-lg" />
            <span className="truncate">Akhanda</span>
          </Link>
          <label className="flex min-w-0 items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-900 ps-2.5">
            <Globe className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden />
            <span className="sr-only">{t("language")}</span>
            <select
              value={profile.language}
              onChange={(e) => updateProfile({ language: e.target.value as LanguageCode })}
              className="h-11 w-36 min-w-0 truncate rounded-e-xl bg-slate-900 pe-1 text-base text-white"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <main className={`mx-auto px-4 pb-28 pt-5 ${wide ? "max-w-6xl" : "max-w-2xl"}`}>{children}</main>

      <nav
        aria-label={t("app_name")}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-[#0b111d]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <ul className="mx-auto grid max-w-2xl grid-cols-3">
          {TABS.map(({ href, label, Icon }) => {
            const active = path.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-center text-xs font-medium ${
                    active ? "text-emerald-300" : "text-slate-300"
                  }`}
                >
                  <Icon className="h-6 w-6" aria-hidden />
                  {t(label)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
