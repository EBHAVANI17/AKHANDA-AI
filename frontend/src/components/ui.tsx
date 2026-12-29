"use client";

import { ChevronDown, Loader2 } from "lucide-react";
import { useApp, type TextKey } from "@/lib/app-state";

/** Text that affects safety. Translations are made by a machine, so the English stays visible beside them. */
export function Both({ k }: { k: TextKey }) {
  const { t, en } = useApp();
  return (
    <span>
      {t(k)}
      <English text={en(k)} />
    </span>
  );
}

export function English({ text }: { text: string | null }) {
  return (
    text && (
      <span lang="en" dir="ltr" className="block text-xs font-normal opacity-80">
        {text}
      </span>
    )
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "bad" | "good"; children: React.ReactNode }) {
  const colour = {
    info: "border-sky-500/40 bg-sky-500/10 text-sky-100",
    bad: "border-rose-500/50 bg-rose-500/10 text-rose-100",
    good: "border-emerald-500/40 bg-emerald-500/10 text-emerald-100",
  }[tone];
  return (
    <p role={tone === "bad" ? "alert" : "status"} className={`rounded-xl border p-3 text-sm leading-relaxed ${colour}`}>
      {children}
    </p>
  );
}

export function Busy({ label }: { label: string }) {
  return (
    <div role="status" className="card flex items-center gap-3 text-base text-slate-100">
      <Loader2 className="h-6 w-6 shrink-0 animate-spin text-emerald-300" aria-hidden />
      {label}
    </div>
  );
}

/** A collapsible report section. Native <details> works with keyboards and screen readers as is. */
export function Section({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group card p-0">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-base font-semibold text-white [&::-webkit-details-marker]:hidden">
        <h2>{title}</h2>
        <ChevronDown className="h-5 w-5 shrink-0 text-slate-300 group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-3 px-4 pb-4 text-sm leading-relaxed text-slate-200">{children}</div>
    </details>
  );
}
