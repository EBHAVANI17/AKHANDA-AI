"use client";

import { useRef } from "react";
import { Check, ChevronDown, Globe, X } from "@/components/icons";
import { useApp } from "@/lib/app-state";
import { LANGUAGES } from "@/lib/languages";

/** "हिन्दी (Hindi)" is shown as its own name with the English name below. */
function names(label: string) {
  const [own, english] = label.split(" (");
  return { own, english: english?.slice(0, -1) };
}

/** Button in the header that opens all languages: a sheet from the bottom on phones, a window on larger screens. */
export function LanguagePicker({ dark }: { dark: boolean }) {
  const { t, profile, updateProfile } = useApp();
  const dialog = useRef<HTMLDialogElement>(null);
  const current = LANGUAGES.find(({ code }) => code === profile.language) ?? LANGUAGES[0];
  const close = () => dialog.current?.close();

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${t("language")}: ${current.label}`}
        onClick={() => dialog.current?.showModal()}
        className={`flex h-11 min-w-0 items-center gap-2 rounded-xl border px-3 text-base font-medium transition ${
          dark ? "border-white/20 bg-white/5 hover:border-white/50 hover:bg-white/10" : "border-line-strong bg-white hover:border-brand hover:bg-mist"
        }`}
      >
        <Globe className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
        <bdi className="truncate leading-normal">{names(current.label).own}</bdi>
        <ChevronDown className="h-4 w-4 shrink-0 opacity-70" aria-hidden />
      </button>

      {/* A tap on the dialog itself, not on its content, is a tap outside the window */}
      <dialog ref={dialog} aria-labelledby="language-title" onClick={(e) => e.target === e.currentTarget && close()} className="language-sheet">
        <div className="flex max-h-[inherit] flex-col">
          <div className="night flex items-start gap-4 px-5 py-5 sm:px-7 sm:py-6">
            <div className="min-w-0 flex-1">
              <h2 id="language-title" className="text-xl font-semibold tracking-tight sm:text-2xl">
                {t("languages_title")}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-white/75">{t("languages_text")}</p>
            </div>
            <button type="button" aria-label={t("close")} onClick={close} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/20 bg-white/5 transition hover:bg-white/15">
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <ul className="grid grid-cols-2 gap-2 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:grid-cols-3 sm:p-6 md:grid-cols-4">
            {LANGUAGES.map(({ code, label }) => {
              const { own, english } = names(label);
              const chosen = code === current.code;
              return (
                <li key={code}>
                  <button
                    type="button"
                    data-language={code}
                    aria-pressed={chosen}
                    autoFocus={chosen}
                    onClick={() => {
                      updateProfile({ language: code });
                      close();
                    }}
                    className={`flex h-full min-h-16 w-full items-center gap-2 rounded-xl border px-3.5 py-2 text-start transition ${
                      chosen ? "navy border-brand text-white" : "border-line bg-white text-ink hover:border-brand hover:bg-lilac"
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-semibold leading-normal">
                        <bdi>{own}</bdi>
                      </span>
                      {english && <span className={`block text-xs ${chosen ? "text-white/80" : "text-muted"}`}>{english}</span>}
                    </span>
                    {chosen && <Check className="h-5 w-5 shrink-0" aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </dialog>
    </>
  );
}
