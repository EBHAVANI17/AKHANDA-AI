"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowRight, Check, Flask, Mic, ScanLine, Stethoscope } from "@/components/icons";
import { Logo } from "@/components/art";
import { ScoreGauge } from "@/components/charts";
import { FoodArc, Person, PERSONAS, type Persona } from "@/components/FoodArc";
import { Words } from "@/components/motion";
import ClickSpark from "@/components/vendor/ClickSpark";
import { useApp, type TextKey } from "@/lib/app-state";
import { LANGUAGES } from "@/lib/languages";

const FEATURES: { Icon: typeof Mic; title: TextKey; text: TextKey }[] = [
  { Icon: Flask, title: "feature_additives", text: "feature_additives_text" },
  { Icon: AlertTriangle, title: "feature_allergy", text: "feature_allergy_text" },
  { Icon: Mic, title: "feature_ask", text: "feature_ask_text" },
  { Icon: Stethoscope, title: "feature_medicine", text: "feature_medicine_text" },
];
const HEADING = "text-2xl font-semibold leading-snug tracking-tight sm:text-[2.1rem] sm:leading-tight";
/** Foods round the person in the title card */
const FOODS = [
  ["banana", "start-[4%] top-[12%]"],
  ["biscuit", "end-[3%] top-[34%]"],
  ["milk", "start-[-2%] top-[46%] max-sm:hidden"],
  ["apple", "end-[12%] top-[4%]"],
] as const;

/** Indian scripts have marks above and below the line, so they need more room; long titles get smaller letters. */
function titleSize(title: string, language: string) {
  if (language === "en-IN") return "text-[2.7rem] leading-[1.06] sm:text-6xl sm:leading-[1.06]";
  return title.length > 42 ? "text-[1.8rem] leading-[1.35] sm:text-[2.5rem] sm:leading-[1.35]" : "text-[2.1rem] leading-[1.3] sm:text-5xl sm:leading-[1.25]";
}

export default function LandingPage() {
  const { t, user, profile, updateProfile } = useApp();
  const title = t("home_title").split(" ");
  const half = Math.ceil(title.length / 2);

  return (
    <ClickSpark sparkColor={["#2a5bb8", "#a9c6fb"]} sparkRadius={24}>
      <div className="mx-auto max-w-7xl space-y-4 px-3 pb-6 pt-3 sm:space-y-6 sm:px-6 sm:pt-6">
        <section className="panel">
          <div className="grid items-end gap-x-8 lg:grid-cols-[1.1fr_1fr]">
            <div className="enter relative z-10 space-y-6 p-6 pb-0 pt-10 sm:p-12 sm:pb-0 lg:self-center lg:p-16">
              <p className="inline-block rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-body">{t("name_meaning")}</p>
              <h1 className={`font-semibold ${titleSize(t("home_title"), profile.language)}`}>
                <Words text={title.slice(0, half).join(" ")} />{" "}
                <span className="text-ice">
                  <Words text={title.slice(half).join(" ")} />
                </span>
              </h1>
              <p className="max-w-xl text-lg leading-relaxed text-body">{t("home_text")}</p>
              <div className="flex flex-wrap gap-3">
                <Link href="/app" className="btn-main min-h-14 w-full px-7 text-lg sm:w-auto">
                  <ScanLine className="h-5 w-5" aria-hidden />
                  {t("home_start")}
                </Link>
                {/* Shown while the session is checked too: /login sends signed-in users on to their page */}
                <Link href={user ? "/home" : "/login"} className="btn-soft min-h-14 w-full px-7 text-lg sm:w-auto">
                  {t(user ? "nav_home" : "sign_in")}
                </Link>
              </div>
            </div>
            <div aria-hidden className="relative mx-auto h-[23rem] w-full max-w-xl sm:h-[32rem] lg:h-[36rem]">
              <span className="absolute bottom-[-18%] left-1/2 -z-10 aspect-square h-[95%] -translate-x-1/2 rounded-full bg-[#1c4186]" />
              <span className="absolute bottom-[-6%] left-1/2 -z-10 aspect-square h-[72%] -translate-x-1/2 rounded-full bg-[#2a56a8]" />
              {FOODS.map(([food, place], i) => (
                <span key={food} className={`absolute ${place}`}>
                  <span className="float grid h-16 w-16 place-items-center rounded-full bg-white shadow-lift sm:h-20 sm:w-20" style={{ animationDelay: `${i * -1.4}s` }}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- already the size it is shown at */}
                    <img src={`/people/f_${food}.webp`} alt="" width={160} height={160} className="h-11 w-11 sm:h-14 sm:w-14" />
                  </span>
                </span>
              ))}
              <div className="absolute inset-0 flex justify-center overflow-hidden">
                <Person persona="women" eager className="h-[103%] w-auto max-w-none self-start" />
              </div>
              <Reading className="bottom-8 start-3 sm:bottom-12 sm:start-0" value="INS 102" label={t("risk_high")} delay={0} />
              <Reading className="bottom-24 end-3 sm:bottom-36 sm:end-2" value="19.72 g" label={t("added_sugar")} delay={1.4} />
            </div>
          </div>
        </section>

        <section className="card p-6 sm:p-10">
          <h2 className={HEADING}>{t("features_title")}</h2>
          <ul className="mt-8 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map(({ Icon, title, text }) => (
              <li key={title} className="flex gap-4 lg:flex-col">
                <span aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-lilac text-brand">
                  <Icon className="h-6 w-6" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold leading-snug">{t(title)}</h3>
                  <p className="mt-1.5 leading-relaxed text-body">{t(text)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <div className="grid gap-4 sm:gap-6 lg:grid-cols-[1fr_1.25fr]">
          <Example />
          <section className="sky flex flex-col justify-between gap-8 p-6 sm:p-10">
            <h2 className={HEADING}>{t("how_title")}</h2>
            <ol className="space-y-3">
              {(["how_1", "how_2", "how_3"] as const).map((step, i) => (
                <li key={step} className="flex items-center gap-4 rounded-2xl bg-white/75 p-4 text-lg leading-relaxed text-ink">
                  <span aria-hidden className="navy grid h-11 w-11 shrink-0 place-items-center rounded-full font-display text-base font-semibold tabular-nums text-white">
                    {i + 1}
                  </span>
                  {t(step)}
                </li>
              ))}
            </ol>
            <Link href="/app" className="btn-main min-h-14 justify-between ps-7 pe-2 text-lg">
              {t("home_start")}
              <span className="go">
                <ArrowRight className="h-5 w-5 rtl:-scale-x-100" aria-hidden />
              </span>
            </Link>
          </section>
        </div>

        <Who />

        <section className="card grid gap-6 p-6 sm:p-10 lg:grid-cols-[1fr_1.7fr] lg:gap-16">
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
        </section>

        <Link href="/app" className="panel flex items-center justify-between gap-6 p-6 transition hover:shadow-lift sm:p-10">
          <span className="max-w-2xl space-y-2">
            <span className={`block font-display ${HEADING}`}>{t("privacy_title")}</span>
            <span className="block leading-relaxed text-body">{t("privacy_text")}</span>
          </span>
          <span className="go h-14 w-14">
            <ArrowRight className="h-6 w-6 rtl:-scale-x-100" aria-hidden />
            <span className="sr-only">{t("home_start")}</span>
          </span>
        </Link>

        <footer className="flex flex-col gap-4 px-3 pb-[env(safe-area-inset-bottom)] pt-4 text-body sm:flex-row sm:items-center sm:gap-10">
          <span className="self-start rounded-2xl bg-white px-4 py-3">
            <Logo className="h-auto w-36 shrink-0" />
          </span>
          <p className="flex-1 text-sm leading-relaxed">{t("ai_note")}</p>
          <Link href="/privacy" className="inline-block min-h-11 py-3 font-medium text-brand underline underline-offset-4">
            {t("privacy")}
          </Link>
        </footer>
      </div>
    </ClickSpark>
  );
}

/** Four kinds of people, and what the report looks at first for each. */
function Who() {
  const { t } = useApp();
  const [who, setWho] = useState<Persona>("gym");
  const { checks } = PERSONAS.find((p) => p.id === who)!;
  return (
    <section className="card grid items-center gap-8 p-6 sm:p-10 lg:grid-cols-[1fr_1.2fr] lg:gap-14">
      <div className="space-y-6">
        <h2 className={HEADING}>{t("who_title")}</h2>
        <div className="grid grid-cols-2 gap-2">
          {PERSONAS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={who === id} onClick={() => setWho(id)} className={`chip min-h-14 rounded-2xl text-base ${who === id ? "chip-on" : ""}`}>
              {t(label)}
            </button>
          ))}
        </div>
        <ul aria-live="polite" className="grid grid-cols-2 gap-x-4 gap-y-4 text-body">
          {checks.map((key) => (
            <li key={key} className="flex items-center gap-3">
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lilac text-brand">
                <Check className="h-5 w-5" />
              </span>
              {t(key)}
            </li>
          ))}
        </ul>
      </div>
      <FoodArc persona={who} className="h-80 sm:h-[26rem]" />
    </section>
  );
}

/** A value read from the example pack. The same facts are in the example report below. */
function Reading({ value, label, delay, className }: { value: string; label: string; delay: number; className: string }) {
  return (
    <div className={`pointer-events-none absolute z-10 ${className}`}>
      <div className="paper float rounded-2xl px-4 py-2.5 shadow-lift" style={{ animationDelay: `${delay}s` }}>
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
    <figure className="card p-6 sm:p-10">
      <figcaption className="border-b border-line pb-4 text-sm font-medium text-muted">{t("example_report")}</figcaption>
      <ScoreGauge score={11} verdict="high_risk" className="mx-auto my-6 w-52" />
      <p className="text-xl font-semibold tracking-tight">{t("example_name")}</p>
      <p className="font-semibold text-rose-700">{t("verdict_high")}</p>
      <p className="mt-3 leading-relaxed text-body">{t("example_text")}</p>
      <ul aria-label={t("additives")} className="mt-5 flex flex-wrap gap-2">
        {["INS 102", "INS 110", "INS 124"].map((code) => (
          <li key={code} dir="ltr" className="rounded-full bg-mist px-3 py-1.5 text-sm font-medium tabular-nums text-body">
            {code}
          </li>
        ))}
      </ul>
    </figure>
  );
}
