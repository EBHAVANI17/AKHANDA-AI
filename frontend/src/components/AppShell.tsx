"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globe, History, House, LogIn, ScanLine, UserRound } from "@/components/icons";
import { useApp } from "@/lib/app-state";
import { LANGUAGES, type LanguageCode } from "@/lib/languages";
import { Logo, LogoMark } from "./art";

const HOME = { href: "/home", label: "nav_home", Icon: House } as const;
const TABS = [
  { href: "/app", label: "nav_scan", Icon: ScanLine },
  { href: "/history", label: "nav_history", Icon: History },
  { href: "/profile", label: "nav_profile", Icon: UserRound },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, updateProfile, t, user } = useApp();
  const path = usePathname();
  const landing = path === "/";
  const tabs = user ? [HOME, ...TABS] : TABS;
  const at = tabs.findIndex(({ href }) => path.startsWith(href));

  return (
    <>
      <header className={`sticky top-0 z-30 border-b pt-[env(safe-area-inset-top)] backdrop-blur-lg ${landing ? "border-white/10 bg-night text-white" : "border-line bg-white/85 lg:ps-60"}`}>
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
          <Link href="/" aria-label="Akhanda" className={`me-auto flex min-h-11 items-center gap-2.5 text-lg font-semibold tracking-tight ${landing ? "" : "lg:invisible"}`}>
            <span className="grid h-11 place-items-center rounded-xl bg-white px-1.5 sm:px-3">
              <LogoMark className="h-9 w-9 sm:hidden" />
              <Logo className="hidden h-8 w-auto sm:block" />
            </span>
          </Link>
          <label className={`flex min-w-0 items-center gap-1.5 rounded-xl border ps-3 ${landing ? "border-white/20 bg-white/5" : "border-line-strong bg-white"}`}>
            <Globe className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
            <span className="sr-only">{t("language")}</span>
            <select
              value={profile.language}
              onChange={(e) => updateProfile({ language: e.target.value as LanguageCode })}
              className={`h-11 w-36 min-w-0 truncate rounded-e-xl bg-transparent pe-1 text-base font-medium ${landing ? "[&>option]:text-ink" : ""}`}
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          {user && (
            <Link href="/home" aria-label={t("welcome")} className="grid h-11 w-11 shrink-0 place-items-center navy rounded-xl text-base font-semibold uppercase text-white">
              {[...(user.name || user.email || "A")][0]}
            </Link>
          )}
          {user === null && !path.startsWith("/login") && (
            <Link href="/login" aria-label={t("sign_in")} className={`${landing ? "btn-light" : "btn-main"} min-h-11 shrink-0 px-3 py-1 sm:px-5`}>
              <LogIn className="h-5 w-5 sm:hidden" aria-hidden />
              <span className="hidden sm:inline">{t("sign_in")}</span>
            </Link>
          )}
        </div>
        {/* A light runs along the header, and on the landing page a line shows how far down you are */}
        <span aria-hidden className={`trace absolute inset-x-0 -bottom-px h-px ${landing ? "text-ice" : "text-brand"}`} />
        {landing && <span aria-hidden className="read-line absolute inset-x-0 -bottom-px h-0.5" />}
      </header>

      <div className={landing ? "overflow-x-clip" : "lg:ps-60"}>
        {/* The key restarts the entrance animation on every page */}
        <main key={path} className={landing ? "" : "mx-auto max-w-6xl px-4 pb-32 pt-5 lg:px-8 lg:pb-12 lg:pt-8"}>
          {children}
        </main>
      </div>

      {!landing && (
        <nav
          aria-label={t("app_name")}
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/92 px-2 pb-[max(0.375rem,env(safe-area-inset-bottom))] pt-1.5 text-muted backdrop-blur-lg lg:inset-y-0 lg:end-auto lg:w-60 lg:border-0 lg:bg-night lg:p-4 lg:text-white/70"
        >
          <span aria-hidden className="mb-8 hidden rounded-xl bg-white px-3 py-2.5 lg:block">
            <Logo className="h-auto w-full" />
          </span>
          <ul
            className={`fluid mx-auto grid max-w-2xl lg:grid-cols-1 lg:gap-1 ${user ? "grid-cols-4" : "grid-cols-3"}`}
            style={{ "--tabs": tabs.length, "--at": at } as React.CSSProperties}
          >
            {/* Slides to the open page. Adapted from Watermelon UI's Fluid Tabs */}
            {at >= 0 && <li aria-hidden className="fluid-pill" />}
            {tabs.map(({ href, label, Icon }) => {
              const active = path.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-center text-xs font-medium transition lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-start lg:text-sm ${
                      active ? "text-brand-deep lg:text-white" : "hover:bg-mist lg:hover:bg-white/5 lg:hover:text-white"
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden />
                    {t(label)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </>
  );
}
