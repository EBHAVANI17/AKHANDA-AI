"use client";

import { useEffect, useMemo, useState } from "react";
import { useApp } from "@/lib/app-state";
import { useRecorder } from "@/lib/recorder";
import { Mic, Square, X } from "./icons";
import { Notice } from "./ui";

export type FirstQuestion = string | Blob;
export const ASK_FIRST_ID = "ask-first";

/** A question typed or spoken before or during a scan. The report answers it once the pack is known. */
export function AskFirst({ value, onChange }: { value: FirstQuestion; onChange: (value: FirstQuestion) => void }) {
  const { t } = useApp();
  const [blocked, setBlocked] = useState(false);
  const { recording, toggle } = useRecorder(onChange, () => setBlocked(true), true);
  const clip = useMemo(() => (typeof value === "string" ? null : URL.createObjectURL(value)), [value]);
  useEffect(() => () => void (clip && URL.revokeObjectURL(clip)), [clip]);

  return (
    <section className="card space-y-3">
      <label htmlFor={ASK_FIRST_ID} className="block text-base font-semibold text-ink">
        {t("ask_first")}
      </label>
      {clip ? (
        <div className="flex items-center gap-2">
          <audio controls src={clip} className="min-w-0 flex-1" />
          <button type="button" onClick={() => onChange("")} aria-label={t("delete")} className="grid h-12 w-12 shrink-0 place-items-center rounded-xl text-muted hover:bg-lilac">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            id={ASK_FIRST_ID}
            value={value as string}
            onChange={(e) => onChange(e.target.value)}
            placeholder={t("ask_example")}
            maxLength={500}
            autoComplete="off"
            disabled={recording}
            className="field min-w-0 flex-1"
          />
          <button
            type="button"
            onClick={() => {
              setBlocked(false);
              void toggle();
            }}
            aria-label={t(recording ? "listening" : "ask_by_voice")}
            className={`${recording ? "btn-danger animate-pulse" : "btn-main"} shrink-0`}
          >
            {recording ? <Square className="h-5 w-5" aria-hidden /> : <Mic className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      )}
      <p className="text-sm text-muted">{recording ? t("listening") : t("ask_first_help")}</p>
      {blocked && <Notice tone="bad">{t("mic_blocked")}</Notice>}
    </section>
  );
}
