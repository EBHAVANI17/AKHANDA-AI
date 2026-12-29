"use client";

import { useEffect, useState } from "react";
import { Loader2, Mic, Send, Square } from "@/components/icons";
import { askQuestion } from "@/lib/api";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import { useRecorder } from "@/lib/recorder";
import type { ProductData, VoiceQAResponse } from "@/lib/types";
import { ListenButton } from "./ListenButton";
import { Notice } from "./ui";

export interface First {
  question: string | Blob;
  /** False when the person was still typing: the text is kept for them to finish */
  ask: boolean;
}

export function AskBox({ product, first, onFirstSent }: { product: ProductData; first?: First | null; onFirstSent?: () => void }) {
  const { t, profile } = useApp();
  const [question, setQuestion] = useState(first && !first.ask ? String(first.question) : "");
  const [answer, setAnswer] = useState<VoiceQAResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TextKey | null>(null);

  const send = async (input: string | Blob) => {
    setBusy(true);
    setError(null);
    setAnswer(null);
    try {
      setAnswer(await askQuestion(product, profile, input));
      setQuestion("");
    } catch (err) {
      setError(errorKey(err));
    } finally {
      setBusy(false);
    }
  };

  const { recording, toggle } = useRecorder(send, () => setError("mic_blocked"));

  // A question asked before or during the scan. The timer lets React's double run in development cancel the first one.
  useEffect(() => {
    if (!first?.ask) return;
    const timer = setTimeout(() => {
      onFirstSent?.();
      void send(first.question);
    });
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per question
  }, [first]);

  return (
    <section className="card space-y-3">
      <h2 className="text-base font-semibold text-ink">{t("ask_title")}</h2>
      <button
        type="button"
        onClick={() => {
          setError(null);
          void toggle();
        }}
        disabled={busy}
        className={recording ? "btn-danger w-full animate-pulse" : "btn-soft w-full"}
      >
        {recording ? <Square className="h-5 w-5" aria-hidden /> : <Mic className="h-5 w-5" aria-hidden />}
        {recording ? t("listening") : t("ask_by_voice")}
      </button>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(question.trim());
        }}
      >
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t("ask_example")}
          aria-label={t("ask_title")}
          maxLength={500}
          enterKeyHint="send"
          className="field min-w-0 flex-1"
        />
        <button type="submit" disabled={busy || recording || !question.trim()} aria-label={t("ask")} className="btn-main shrink-0">
          {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Send className="h-5 w-5 rtl:-scale-x-100" aria-hidden />}
        </button>
      </form>
      {error && <Notice tone="bad">{t(error)}</Notice>}
      {answer && (
        <div role="status" className="space-y-2 rounded-xl bg-mist p-3 text-sm leading-relaxed">
          <p dir="auto" className="text-muted">{answer.question}</p>
          <p dir="auto" className="text-body">{answer.answer_text}</p>
          {answer.audio_base64 ? (
            <audio controls autoPlay className="w-full" src={`data:${answer.mime_type};base64,${answer.audio_base64}`} />
          ) : (
            <ListenButton text={answer.answer_text} language={profile.language} />
          )}
        </div>
      )}
    </section>
  );
}
