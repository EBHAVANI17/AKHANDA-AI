"use client";

import { ChevronDown, Loader2 } from "@/components/icons";
import { PackArt } from "./art";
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
    info: "border-sky-500/40 bg-sky-50 text-sky-900",
    bad: "border-rose-500/50 bg-rose-50 text-rose-900",
    good: "border-emerald-500/40 bg-emerald-50 text-emerald-800",
  }[tone];
  return (
    <p role={tone === "bad" ? "alert" : "status"} className={`rounded-xl border p-3 text-sm leading-relaxed ${colour}`}>
      {children}
    </p>
  );
}

export function Busy({ label }: { label: string }) {
  return (
    <div role="status" className="card flex items-center gap-3 text-base font-medium text-body">
      <Loader2 className="h-6 w-6 shrink-0 animate-spin text-brand" aria-hidden />
      {label}
    </div>
  );
}

/** The wait for a scan, which can take a minute. */
export function Scanning({ label }: { label: string }) {
  return (
    <div role="status" className="panel flex flex-col items-center gap-6 px-6 py-12 text-center text-xl font-bold">
      <PackArt className="h-60" />
      {label}
      {/* We cannot know how long is left, so the light only moves. Adapted from Watermelon UI's Labeled Progress Indicator */}
      <span aria-hidden className="h-2.5 w-full max-w-xs overflow-hidden rounded-full border border-white/10 bg-white/10">
        <span className="sheen block h-full w-1/2 rounded-full bg-linear-to-r from-transparent via-ice to-transparent" />
      </span>
    </div>
  );
}

/** A collapsible report section. Native <details> works with keyboards and screen readers as is. */
export function Section({ title, open, children }: { title: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group card overflow-hidden p-0">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 text-lg font-bold text-ink [&::-webkit-details-marker]:hidden">
        <h2>{title}</h2>
        <ChevronDown className="h-5 w-5 shrink-0 text-brand transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-3 px-5 pb-5 text-base leading-relaxed text-body">{children}</div>
    </details>
  );
}
