"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Check, ScanLine } from "@/components/icons";
import { AlertArt, CapsuleArt, Logo, MoleculeArt, VoiceArt } from "@/components/art";
import { ScoreGauge } from "@/components/charts";
import { FoodArc, People, PERSONAS, type Persona } from "@/components/FoodArc";
import { Words } from "@/components/motion";
import ClickSpark from "@/components/vendor/ClickSpark";
import { useApp, type TextKey } from "@/lib/app-state";
import { LANGUAGES } from "@/lib/languages";

const FEATURES: { Art: (props: { className?: string }) => React.ReactNode; title: TextKey; text: TextKey }[] = [
  { Art: MoleculeArt, title: "feature_additives", text: "feature_additives_text" },
  { Art: AlertArt, title: "feature_allergy", text: "feature_allergy_text" },
  { Art: VoiceArt, title: "feature_ask", text: "feature_ask_text" },
  { Art: CapsuleArt, title: "feature_medicine", text: "feature_medicine_text" },
];
const HEADING = "text-2xl font-semibold leading-snug tracking-tight sm:text-4xl sm:leading-tight";

/** Indian scripts have marks above and below the line, so they need more room; long titles get smaller letters. */
function titleSize(title: string, language: string) {
  if (language === "en-IN") return "text-[2.6rem] leading-[1.05] sm:text-6xl sm:leading-[1.05]";
  return title.length > 42 ? "text-[1.9rem] leading-[1.35] sm:text-[2.6rem] sm:leading-[1.35]" : "text-[2.2rem] leading-[1.3] sm:text-5xl sm:leading-[1.25]";
}

export default function LandingPage() {
  const { t, user, profile, updateProfile } = useApp();

  return (
    <ClickSpark sparkColor={["#2346e0"]} sparkRadius={24}>
      <Band className="bg-white pt-8 lg:pt-12">
        <div className="grid items-center gap-8 lg:grid-cols-[1.05fr_1fr] lg:gap-12">
          <div className="enter relative z-10 space-y-6">
            <p className="font-medium text-cobalt">{t("name_meaning")}</p>
            <h1 className={`font-semibold ${titleSize(t("home_title"), profile.language)}`}>
              <Words text={t("home_title")} />
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-body">{t("home_text")}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link href="/app" className="btn-main min-h-14 w-full px-6 text-lg sm:w-auto">
                <ScanLine className="h-5 w-5" aria-hidden />
                {t("home_start")}
              </Link>
              {/* Shown while the session is checked too: /login sends signed-in users on to their page */}
              <Link href={user ? "/home" : "/login"} className="btn-soft min-h-14 w-full px-6 text-lg sm:w-auto">
                {t(user ? "nav_home" : "sign_in")}
              </Link>
            </div>
          </div>
          <div className="relative">
            <People className="h-[24rem] sm:h-[30rem]" />
            <Reading className="start-0 bottom-20 sm:-start-6" value="INS 102" label={t("risk_high")} delay={0} />
            <Reading className="end-0 top-2 sm:-end-4 sm:top-8" value="19.72 g" label={t("added_sugar")} delay={1.4} />
          </div>
        </div>
      </Band>

      <Band>
        <div className="reveal grid items-center gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-20">
          <Example />
          <div className="space-y-6">
            <h2 className={HEADING}>{t("how_title")}</h2>
            <ol className="divide-y divide-line border-y border-line">
              {(["how_1", "how_2", "how_3"] as const).map((step, i) => (
                <li key={step} className="flex items-start gap-4 py-5 text-lg leading-relaxed text-body">
                  <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lilac font-display text-base font-semibold tabular-nums text-cobalt">
                    {i + 1}
                  </span>
                  {t(step)}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Band>

      <Band className="bg-white">
        <div className="reveal space-y-8">
          <h2 className={HEADING}>{t("features_title")}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ Art, title, text }) => (
              <li key={title} className="card">
                <div className="rounded-2xl bg-lilac py-4">
                  <Art className="h-28 w-full" />
                </div>
                <h3 className="mt-5 text-lg font-semibold leading-snug">{t(title)}</h3>
                <p className="mt-2 leading-relaxed text-body">{t(text)}</p>
              </li>
            ))}
          </ul>
        </div>
      </Band>

      <Who />

      <Band className="bg-white">
        <div className="grid gap-6 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
          <div className="space-y-3">
            <h2 className={HEADING}>{t("languages_title")}</h2>
            <p className="leading-relaxed text-body">{t("languages_text")}</p>
          </div>
          <div className="flex flex-wrap content-start gap-2">
            {LANGUAGES.map(({ code, label }) => (
              <button key={code} type="button" aria-pressed={profile.language === code} onClick={() => updateProfile({ language: code })} className={`chip ${profile.language === code ? "chip-on" : ""}`}>
                <bdi>{label}</bdi>
              </button>
            ))}
          </div>
        </div>
      </Band>

      <Band>
        <div className="panel flex flex-col items-start gap-6 p-6 sm:p-10 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-3">
            <h2 className={HEADING}>{t("privacy_title")}</h2>
            <p className="leading-relaxed text-body">{t("privacy_text")}</p>
          </div>
          <Link href="/app" className="btn-main min-h-14 shrink-0 px-6 text-lg">
            {t("home_start")}
            <ArrowRight className="h-5 w-5 rtl:-scale-x-100" aria-hidden />
          </Link>
        </div>
      </Band>

      <footer className="border-t border-line bg-white pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-8 text-body">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 sm:flex-row sm:items-center sm:gap-10">
          <Logo className="h-auto w-44 shrink-0" />
          <p className="flex-1 text-sm leading-relaxed">{t("ai_note")}</p>
          <Link href="/privacy" className="inline-block min-h-11 py-3 font-medium text-brand underline underline-offset-4">
            {t("privacy")}
          </Link>
        </div>
      </footer>
    </ClickSpark>
  );
}

/** One part of the page. Parts are white and light grey in turn. */
function Band({ className = "", children }: { className?: string; children: React.ReactNode }) {
  return (
    <section className={`overflow-hidden ${className}`}>
      <div className="mx-auto max-w-6xl px-4 py-12 sm:py-20">{children}</div>
    </section>
  );
}

/** Four kinds of people, and what the report looks at first for each. */
function Who() {
  const { t } = useApp();
  const [who, setWho] = useState<Persona>("gym");
  const { checks } = PERSONAS.find((p) => p.id === who)!;
  return (
    <Band>
      <div className="reveal grid items-center gap-8 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
        <div className="space-y-6">
          <h2 className={HEADING}>{t("who_title")}</h2>
          <div className="grid grid-cols-2 gap-2">
            {PERSONAS.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={who === id} onClick={() => setWho(id)} className={`chip min-h-14 text-base ${who === id ? "chip-on" : ""}`}>
                {t(label)}
              </button>
            ))}
          </div>
          <ul aria-live="polite" className="grid grid-cols-2 gap-x-6 text-body">
            {checks.map((key) => (
              <li key={key} className="flex items-center gap-3 border-b border-line py-3">
                <Check className="h-5 w-5 shrink-0 text-brand" aria-hidden />
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
        <FoodArc persona={who} className="h-80 sm:h-[26rem]" />
      </div>
    </Band>
  );
}

/** A value read from the example pack. The same facts are in the example report below. */
function Reading({ value, label, delay, className }: { value: string; label: string; delay: number; className: string }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute z-10 ${className}`}>
      <div className="float rounded-2xl border border-line bg-white px-4 py-2.5 shadow-lift" style={{ animationDelay: `${delay}s` }}>
        <bdi dir="ltr" className="block font-display text-lg font-semibold tabular-nums">
          {value}
        </bdi>
        <span className="block text-sm text-muted">{label}</span>
      </div>
    </div>
  );
}

/** Real result of our test pack AKH006, shown without its brand. */
function Example() {
  const { t } = useApp();
  return (
    <figure className="card p-6 sm:p-8">
      <figcaption className="border-b border-line pb-4 text-sm font-medium text-muted">{t("example_report")}</figcaption>
      <ScoreGauge score={11} verdict="high_risk" className="mx-auto my-6 w-52" />
      <p className="text-xl font-semibold tracking-tight">{t("example_name")}</p>
      <p className="font-semibold text-rose-700">{t("verdict_high")}</p>
      <p className="mt-3 leading-relaxed text-body">{t("example_text")}</p>
      <ul aria-label={t("additives")} className="mt-5 flex flex-wrap gap-2">
        {["INS 102", "INS 110", "INS 124"].map((code) => (
          <li key={code} dir="ltr" className="rounded-lg border border-line px-3 py-1.5 text-sm font-medium tabular-nums text-body">
            {code}
          </li>
        ))}
      </ul>
    </figure>
  );
}
