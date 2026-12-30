"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, Pencil } from "@/components/icons";
import { foodLabel } from "@/components/ReportView";
import english from "@/i18n/en-IN.json";
import { useApp, type TextKey } from "@/lib/app-state";
import { LANGUAGES, RTL, type LanguageCode } from "@/lib/languages";

/** Not offered yet: the sentence on the card has no translation in these languages, and a card must be understood. */
const WITHOUT: LanguageCode[] = ["sa-IN", "ks-IN", "sat-IN", "mni-IN", "brx-IN"];

/** A card to show a cook or a shopkeeper: large, in their language, with the English below. */
export default function AllergyCardPage() {
  const { t, profile } = useApp();
  const [chosen, setChosen] = useState<LanguageCode | null>(null);
  const language = chosen ?? (WITHOUT.includes(profile.language) ? "en-IN" : profile.language);
  const [loaded, setLoaded] = useState<{ language: LanguageCode; texts: Partial<Record<TextKey, string>> }>({ language: "en-IN", texts: english });

  useEffect(() => {
    let active = true;
    import(`@/i18n/${language}.json`).then((file) => active && setLoaded({ language, texts: file.default })).catch(() => {}); // stays as it was
    return () => {
      active = false;
    };
  }, [language]);

  const say = (key: TextKey) => loaded.texts[key] ?? english[key];
  const inEnglish = loaded.language === "en-IN";
  const foods = profile.sensitivities;

  return (
    <div className="enter mx-auto max-w-3xl space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl print:hidden">{t("card_title")}</h1>
      {foods.length === 0 ? (
        <div className="card space-y-4 py-8 text-center">
          <p className="text-body">{t("feature_allergy_text")}</p>
          <Link href="/profile" className="btn-main">
            <Pencil className="h-5 w-5" aria-hidden />
            {t("avoid_title")}
          </Link>
        </div>
      ) : (
        <>
          <label className="block space-y-1 print:hidden">
            <span className="font-medium">{t("languages_title")}</span>
            <select value={language} onChange={(e) => setChosen(e.target.value as LanguageCode)} className="field">
              {LANGUAGES.filter(({ code }) => !WITHOUT.includes(code)).map(({ code, label }) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <section data-card lang={loaded.language.split("-")[0].replace("od", "or")} dir={RTL.includes(loaded.language) ? "rtl" : "ltr"} className="space-y-6 rounded-3xl border-4 border-rose-600 bg-white p-6 sm:p-10">
            <AlertTriangle className="h-12 w-12 text-rose-600" aria-hidden />
            <div>
              <p className="text-2xl font-semibold leading-snug sm:text-3xl sm:leading-snug">{say("card_text")}</p>
              {!inEnglish && (
                <p lang="en" dir="ltr" className="mt-2 text-muted">
                  {english.card_text}
                </p>
              )}
            </div>
            <ul className="divide-y divide-line border-y border-line">
              {foods.map((food) => {
                const name = foodLabel(food, say);
                const plain = foodLabel(food, (key) => english[key]);
                return (
                  <li key={food} className="py-4 text-3xl font-bold leading-snug text-rose-800 sm:text-4xl sm:leading-snug">
                    {name}
                    {name !== plain && (
                      <span lang="en" dir="ltr" className="block text-base font-normal text-muted">
                        {plain}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
          <Link href="/profile" className="btn-soft w-full print:hidden">
            <Pencil className="h-5 w-5" aria-hidden />
            {t("edit")}
          </Link>
        </>
      )}
    </div>
  );
}
