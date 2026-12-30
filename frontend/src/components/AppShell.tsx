"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bowl, Flask, History, House, LogIn, Scale, ScanLine, ShieldCheck, UserRound } from "@/components/icons";
import { useApp } from "@/lib/app-state";
import { Logo, LogoMark } from "./art";
import { LanguagePicker } from "./LanguagePicker";

const HOME = { href: "/home", label: "nav_home", Icon: House } as const;
const TABS = [
  { href: "/app", label: "nav_scan", Icon: ScanLine },
  { href: "/history", label: "nav_history", Icon: History },
  { href: "/today", label: "nav_today", Icon: Bowl },
  { href: "/compare", label: "nav_compare", Icon: Scale },
  { href: "/additives", label: "additives", Icon: Flask },
  { href: "/card", label: "card_title", Icon: ShieldCheck },
  { href: "/profile", label: "nav_profile", Icon: UserRound },
] as const;
/** A phone has no room for these: History, Scan and the reports lead to them. */
const WIDE_ONLY: string[] = ["/compare", "/additives", "/card"];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, user } = useApp();
  const path = usePathname();
  const landing = path === "/";
  const login = path.startsWith("/login");
  const menu = !landing && !login; // signing in needs no menu: the logo and "continue without an account" lead on
  const tabs = user ? [HOME, ...TABS] : TABS;

  return (
    <>
      <header className={`sticky top-0 z-30 border-b print:hidden pt-[env(safe-area-inset-top)] backdrop-blur-lg ${landing ? "border-line bg-white/90" : `border-line bg-white/90 ${menu ? "lg:ps-56" : ""}`}`}>
        <div className={`mx-auto flex h-16 items-center gap-2 px-4 ${menu ? "max-w-[88rem] lg:px-8" : "max-w-6xl"}`}>
          <Link href="/" aria-label="Akhanda" className={`me-auto flex min-h-11 items-center gap-2.5 text-lg font-semibold tracking-tight ${menu ? "lg:invisible" : ""}`}>
            <span className="grid h-11 place-items-center rounded-xl bg-white px-1.5 sm:px-3">
              <LogoMark className="h-9 w-9 sm:hidden" />
              <Logo className="hidden h-8 w-auto sm:block" />
            </span>
          </Link>
          <LanguagePicker />
          {user && (
            <Link href="/home" aria-label={t("welcome")} className="grid h-11 w-11 shrink-0 place-items-center navy rounded-full text-base font-semibold uppercase text-white">
              {[...(user.name || user.email || "A")][0]}
            </Link>
          )}
          {user === null && !login && (
            <Link href="/login" aria-label={t("sign_in")} className={`btn-main min-h-11 shrink-0 px-3 py-1 sm:px-5`}>
              <LogIn className="h-5 w-5 sm:hidden" aria-hidden />
              <span className="hidden sm:inline">{t("sign_in")}</span>
            </Link>
          )}
        </div>
        {/* Shows how far down the landing page you are */}
        {landing && <span aria-hidden className="read-line absolute inset-x-0 -bottom-px h-0.5" />}
      </header>

      <div className={landing ? "overflow-x-clip" : menu ? "lg:ps-56" : ""}>
        {/* The key restarts the entrance animation on every page */}
        <main key={path} className={landing ? "" : `mx-auto max-w-[88rem] px-4 pt-5 lg:px-8 lg:pb-12 lg:pt-8 ${menu ? "pb-32" : "pb-10"}`}>
          {children}
        </main>
      </div>

      {menu && (
        <nav
          aria-label={t("app_name")}
          className="fixed inset-x-4 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 mx-auto max-w-md rounded-full bg-white/95 p-2 text-muted shadow-lift ring-1 ring-line backdrop-blur-lg print:hidden lg:inset-x-auto lg:inset-y-0 lg:start-0 lg:mx-0 lg:w-56 lg:overflow-y-auto lg:rounded-none lg:border-e lg:border-line lg:bg-white lg:p-4 lg:shadow-none lg:ring-0"
        >
          <span aria-hidden className="mb-6 hidden px-3 py-2 lg:block">
            <Logo className="h-auto w-full" />
          </span>
          <ul className="flex items-center justify-between gap-1 lg:flex-col lg:items-stretch">
            {tabs.map(({ href, label, Icon }) => {
              const active = path.startsWith(href);
              return (
                <li key={href} className={`${active ? "min-w-0" : "flex flex-1 max-lg:justify-center"} ${WIDE_ONLY.includes(href) ? "max-lg:hidden" : ""}`}>
                  {/* On phones only the open page shows its name, so the bar stays small in every language */}
                  <Link
                    href={href}
                    aria-label={t(label)}
                    aria-current={active ? "page" : undefined}
                    className={`flex h-12 items-center gap-2.5 rounded-full text-sm font-semibold transition lg:rounded-xl lg:w-full lg:px-4 ${
                      active ? "bg-lilac px-4 text-cobalt" : "min-w-12 hover:bg-mist hover:text-ink max-lg:justify-center"
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden />
                    <span className={active ? "truncate leading-normal" : "hidden truncate leading-normal lg:inline"}>{t(label)}</span>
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
