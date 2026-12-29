"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "@/components/icons";
import { ConditionsField, FoodsField, GoalsField, WhoField } from "@/components/HealthFields";
import { useApp } from "@/lib/app-state";

const STEPS = [
  [WhoField, ConditionsField],
  [FoodsField],
  [GoalsField],
];

/** Asked once on each phone, after the first sign-in. Every answer can be left empty and changed later in the profile. */
export default function WelcomePage() {
  const { t, user, ready, updateProfile } = useApp();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;

  const finish = () => {
    updateProfile({ health_asked: true });
    router.replace(user ? "/home" : "/app");
  };
  const go = (next: number) => {
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <fieldset disabled={!ready} className="mx-auto max-w-2xl space-y-4">
      <header className="panel space-y-4 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div role="progressbar" aria-label={t("health_title")} aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} className="flex flex-1 gap-1.5">
            {STEPS.map((_, i) => (
              <span key={i} className={`h-1 flex-1 rounded-full transition-colors duration-500 ${i <= step ? "bg-ice" : "bg-white/20"}`} />
            ))}
          </div>
          <bdi dir="ltr" className="text-sm tabular-nums text-white/75">
            {step + 1}/{STEPS.length}
          </bdi>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">{t("health_title")}</h1>
        <p className="leading-relaxed text-white/80">{t("health_intro")}</p>
      </header>

      <div key={step} className="enter space-y-4">
        {STEPS[step].map((Field, i) => (
          <Field key={i} />
        ))}
      </div>
      <p className="text-sm leading-relaxed text-muted">{t("health_note")}</p>

      <div className="flex flex-wrap gap-2">
        {step > 0 && (
          <button type="button" onClick={() => go(step - 1)} className="btn-soft">
            <ArrowLeft className="h-5 w-5 rtl:-scale-x-100" aria-hidden />
            {t("back")}
          </button>
        )}
        <button type="button" onClick={last ? finish : () => go(step + 1)} className="btn-main flex-1">
          {t(last ? "save" : "next")}
          {last ? <Check className="h-5 w-5" aria-hidden /> : <ArrowRight className="h-5 w-5 rtl:-scale-x-100" aria-hidden />}
        </button>
      </div>
      <button type="button" onClick={finish} className="min-h-11 w-full text-sm text-muted underline">
        {t("skip")}
      </button>
    </fieldset>
  );
}
