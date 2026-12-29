"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useState } from "react";
import { ArrowRight, Barcode, Check, Globe, ScanLine, ShieldCheck, Star, UserRound } from "@/components/icons";
import { AlertArt, CapsuleArt, Logo, MoleculeArt, PackArt, Tilt, VoiceArt } from "@/components/art";
import { ScoreGauge } from "@/components/charts";
import { FoodArc, PERSONAS, type Persona } from "@/components/FoodArc";
import { Ripple, Words } from "@/components/motion";
import BackgroundPaths from "@/components/vendor/BackgroundPaths";
import ClickSpark from "@/components/vendor/ClickSpark";
import GlareHover from "@/components/vendor/GlareHover";
import { FOODS } from "@/components/ReportView";
import { useApp, type TextKey } from "@/lib/app-state";
import { LANGUAGES } from "@/lib/languages";

// three.js is large, so it loads after the page can already be read and used
const PackScene = dynamic(() => import("@/components/PackScene"), { ssr: false });

const FEATURES: { Art: (props: { className?: string }) => React.ReactNode; title: TextKey; text: TextKey; size: string }[] = [
  { Art: MoleculeArt, title: "feature_additives", text: "feature_additives_text", size: "lg:col-span-3" },
  { Art: AlertArt, title: "feature_allergy", text: "feature_allergy_text", size: "lg:col-span-2" },
  { Art: VoiceArt, title: "feature_ask", text: "feature_ask_text", size: "lg:col-span-2" },
  { Art: CapsuleArt, title: "feature_medicine", text: "feature_medicine_text", size: "lg:col-span-3" },
];
const NUTRIENTS = ["energy", "protein", "carbohydrate", "sugar", "added_sugar", "fat", "saturated_fat", "sodium", "fibre"] as const;
const HEADING = "text-3xl font-semibold leading-tight tracking-tight sm:text-5xl sm:leading-[1.2]";

/** Indian scripts have marks above and below the line, so they need more room; long titles get smaller letters. */
function titleSize(title: string, language: string) {
  if (language === "en-IN") return "text-[2.6rem] leading-[1.08] tracking-[-0.035em] sm:text-7xl sm:leading-[1.02]";
  return title.length > 42 ? "text-[2rem] leading-[1.35] sm:text-5xl sm:leading-[1.35]" : "text-[2.4rem] leading-[1.3] sm:text-6xl sm:leading-[1.25]";
}

export default function LandingPage() {
  const { t, user, profile, updateProfile } = useApp();
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  return (
    <ClickSpark sparkColor={["#ffffff", "#8fb2ff", "#f0b41c"]} sparkRadius={34}>
      <Frame at={1} dark first Icon={ScanLine} strip={FOODS.map(({ label }) => t(label))}>
        <div className="grid-lines relative isolate grid items-center lg:grid-cols-[1.05fr_1fr]">
          <div className="enter relative z-10 space-y-6 pt-8 lg:py-10">
            <p className="flex items-center gap-3 text-lg font-medium text-ice">
              <span aria-hidden className="h-px w-10 shrink-0 bg-ice" />
              {t("name_meaning")}
            </p>
            <h1 className={`font-semibold ${titleSize(t("home_title"), profile.language)}`}>
              <Words text={t("home_title")} />
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-white/75">{t("home_text")}</p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link href="/app" className="btn-light min-h-14 w-full px-6 text-lg sm:w-auto">
                <ScanLine className="h-5 w-5" aria-hidden />
                {t("home_start")}
              </Link>
              {/* Shown while the session is checked too: /login sends signed-in users on to their page */}
              <Link href={user ? "/home" : "/login"} className="btn-ghost min-h-14 w-full px-6 text-lg sm:w-auto">
                {t(user ? "nav_home" : "sign_in")}
              </Link>
            </div>
          </div>
          <div className="relative h-[27rem] sm:h-[34rem] lg:h-[38rem]">
            {/* The drawing shows until the 3D pack is ready, and stays on devices without 3D */}
            <PackArt className={`absolute inset-0 m-auto h-3/5 transition-opacity duration-700 ${ready ? "opacity-0" : ""}`} />
            <div aria-hidden className={`absolute inset-0 transition-opacity duration-1000 lg:-inset-x-10 ${ready ? "" : "opacity-0"}`}>
              <PackScene onReady={onReady} />
            </div>
            <Reading className="start-0 top-4 lg:top-[8%]" value="INS 102" label={t("risk_high")} delay={0} />
            <Reading className="bottom-[10%] end-0" value="19.72 g" label={t("added_sugar")} delay={1.4} />
          </div>
        </div>
      </Frame>

      <Frame at={2} Icon={Barcode} strip={["INS 102", "INS 110", "INS 124", "INS 211", "INS 322", "INS 330", "INS 500", "INS 503", "INS 621"]}>
        <div className="reveal grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1fr_1.15fr] lg:gap-20">
          <Tilt>
            <Example />
          </Tilt>
          <div className="space-y-8">
            <h2 className={HEADING}>{t("how_title")}</h2>
            <ol className="border-t border-line-strong">
              {(["how_1", "how_2", "how_3"] as const).map((step, i) => (
                <li key={step} className="flex items-start gap-5 border-b border-line-strong py-6 text-lg leading-relaxed text-body">
                  <span aria-hidden className="navy grid h-9 w-9 shrink-0 place-items-center rounded-lg font-semibold tabular-nums text-white">
                    {i + 1}
                  </span>
                  {t(step)}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Frame>

      <Frame at={3} dark Icon={Star} strip={NUTRIENTS.map((k) => t(k))}>
        <div className="reveal space-y-10 py-14 sm:py-20">
          <h2 className={HEADING}>{t("features_title")}</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {FEATURES.map(({ Art, title, text, size }) => (
              <li key={title} className={size}>
                <Tilt className="h-full">
                  <GlareHover width="100%" height="100%" borderRadius="1.5rem" background="rgb(255 255 255 / 0.05)" borderColor="rgb(255 255 255 / 0.14)" glareColor="#8fb2ff" glareOpacity={0.35}>
                    <div className="flex h-full w-full flex-col p-6 sm:p-8">
                      <Art className="mb-8 h-36 w-full" />
                      <h3 className="mt-auto text-xl font-semibold tracking-tight">{t(title)}</h3>
                      <p className="mt-2 leading-relaxed text-white/70">{t(text)}</p>
                    </div>
                  </GlareHover>
                </Tilt>
              </li>
            ))}
          </ul>
        </div>
      </Frame>

      <Who />

      <Frame at={5} dark Icon={Globe} strip={LANGUAGES.map(({ label }) => label.replace(/ \(.*/, ""))}>
        <div aria-hidden className="absolute inset-0 -z-10 text-glow opacity-40">
          <BackgroundPaths className="h-full">{null}</BackgroundPaths>
        </div>
        <div className="grid gap-8 py-14 sm:py-20 lg:grid-cols-[1fr_1.6fr] lg:gap-16">
          <div className="space-y-4">
            <h2 className={HEADING}>{t("languages_title")}</h2>
            <p className="text-lg leading-relaxed text-white/75">{t("languages_text")}</p>
          </div>
          <Ripple className="flex flex-wrap content-start gap-2">
            {LANGUAGES.map(({ code, label }) => (
              <button key={code} type="button" aria-pressed={profile.language === code} onClick={() => updateProfile({ language: code })} className={`chip text-base ${profile.language === code ? "chip-on" : ""}`}>
                <bdi>{label}</bdi>
              </button>
            ))}
          </Ripple>
        </div>
      </Frame>

      <Frame at={6} Icon={ShieldCheck}>
        <div className="reveal flex flex-col items-start gap-8 py-14 sm:py-20 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-4">
            <h2 className={HEADING}>{t("privacy_title")}</h2>
            <p className="text-lg leading-relaxed text-body">{t("privacy_text")}</p>
          </div>
          <Link href="/app" className="btn-main min-h-14 shrink-0 px-6 text-lg">
            {t("home_start")}
            <ArrowRight className="h-5 w-5 rtl:-scale-x-100" aria-hidden />
          </Link>
        </div>
      </Frame>

      <footer className="relative -mt-10 overflow-hidden rounded-t-[2.5rem] bg-white pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-10 text-body">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 sm:flex-row sm:items-center sm:gap-10">
          <Logo className="rise-in h-auto w-52 shrink-0" />
          <p className="flex-1 text-sm leading-relaxed">{t("ai_note")}</p>
          <Link href="/privacy" className="inline-block min-h-11 py-3 font-medium text-brand underline underline-offset-4">
            {t("privacy")}
          </Link>
        </div>
        <span aria-hidden className="trace absolute inset-x-0 top-0 h-0.5 text-brand" />
      </footer>
    </ClickSpark>
  );
}

/** Four kinds of people, and what the report looks at first for each. */
function Who() {
  const { t } = useApp();
  const [who, setWho] = useState<Persona>("gym");
  const { checks } = PERSONAS.find((p) => p.id === who)!;
  return (
    <Frame at={4} Icon={UserRound}>
      <div className="reveal grid items-center gap-8 py-14 sm:py-20 lg:grid-cols-[1fr_1.2fr] lg:gap-16">
        <div className="space-y-6">
          <h2 className={HEADING}>{t("who_title")}</h2>
          <div className="grid grid-cols-2 gap-2">
            {PERSONAS.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={who === id} onClick={() => setWho(id)} className={`chip min-h-14 text-base ${who === id ? "chip-on" : ""}`}>
                {t(label)}
              </button>
            ))}
          </div>
          <ul aria-live="polite" className="grid grid-cols-2 gap-x-6 border-t border-line-strong text-lg text-body">
            {checks.map((key) => (
              <li key={key} className="flex items-center gap-3 border-b border-line-strong py-3">
                <Check className="h-5 w-5 shrink-0 text-brand" aria-hidden />
                {t(key)}
              </li>
            ))}
          </ul>
        </div>
        <FoodArc persona={who} className="h-80 sm:h-[28rem]" />
      </div>
    </Frame>
  );
}

/** One band of the page, dark or light in turn, with a small moving header and footer of its own. */
function Frame({ at, dark, first, Icon, strip, children }: { at: number; dark?: boolean; first?: boolean; Icon: typeof Globe; strip?: string[]; children: React.ReactNode }) {
  return (
    <section className={`relative isolate overflow-hidden ${first ? "" : "-mt-10 rounded-t-[2.5rem]"} ${dark ? "night" : "bg-mist text-ink"}`}>
      <div className="mx-auto max-w-6xl px-4">
        <div aria-hidden dir="ltr" className={`flex items-center gap-4 pt-7 text-sm font-medium tabular-nums ${dark ? "text-ice" : "text-brand"}`}>
          <Icon className="h-6 w-6" />
          <span className="trace h-0.5 flex-1" />
          {at}/6
        </div>
        {children}
      </div>
      <div className={`${dark ? "border-white/10 text-white/65" : "border-line-strong text-body"} ${strip ? "border-t" : ""} pb-10`}>{strip && <Strip items={strip} back={!dark} />}</div>
    </section>
  );
}

/** Words that slide past without end. Decoration: the same words are in the app itself. */
function Strip({ items, back }: { items: string[]; back?: boolean }) {
  return (
    <div aria-hidden dir="ltr" className="overflow-hidden py-5 [mask-image:linear-gradient(90deg,transparent,black_15%,black_85%,transparent)]">
      <div className="marquee flex w-max" style={back ? { animationDirection: "reverse" } : undefined}>
        {[0, 1].map((copy) => (
          <ul key={copy} className="flex min-w-[100vw] shrink-0 justify-around">
            {items.map((item) => (
              <li key={item} className="flex items-center gap-10 whitespace-nowrap pe-10">
                <bdi>{item}</bdi>
                <span className="h-1 w-1 rounded-full bg-current" />
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

/** A value read from the example pack, floating beside the 3D model. The same facts are in the example report below. */
function Reading({ value, label, delay, className }: { value: string; label: string; delay: number; className: string }) {
  return (
    <div aria-hidden className={`float glass pointer-events-none absolute rounded-2xl px-4 py-3 ${className}`} style={{ animationDelay: `${delay}s` }}>
      <bdi dir="ltr" className="block text-lg font-semibold tabular-nums">
        {value}
      </bdi>
      <span className="block text-sm text-white/75">{label}</span>
    </div>
  );
}

/** Real result of our test pack AKH006, shown without its brand. */
function Example() {
  const { t } = useApp();
  return (
    <figure className="rounded-3xl bg-white p-6 text-ink shadow-lift sm:p-8">
      <figcaption className="border-b border-line pb-4 text-sm font-medium text-muted">{t("example_report")}</figcaption>
      <ScoreGauge score={11} verdict="high_risk" className="mx-auto my-6 w-52" />
      <p className="text-xl font-semibold tracking-tight">{t("example_name")}</p>
      <p className="font-semibold text-rose-700">{t("verdict_high")}</p>
      <p className="mt-3 leading-relaxed text-body">{t("example_text")}</p>
      <ul aria-label={t("additives")} className="mt-5 flex flex-wrap gap-2">
        {["INS 102", "INS 110", "INS 124"].map((code) => (
          <li key={code} dir="ltr" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-sm font-medium tabular-nums text-rose-900">
            {code}
          </li>
        ))}
      </ul>
    </figure>
  );
}
