"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Send, Square } from "lucide-react";
import { askQuestion } from "@/lib/api";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import type { ProductData, VoiceQAResponse } from "@/lib/types";
import { Notice } from "./ui";

const MAX_RECORDING_MS = 30_000; // the speech service refuses longer clips

export function AskBox({ product }: { product: ProductData }) {
  const { t, profile } = useApp();
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<VoiceQAResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<TextKey | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);

  useEffect(() => () => recorder.current?.stream.getTracks().forEach((track) => track.stop()), []);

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

  const toggleRecording = async () => {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    setError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("mic_blocked");
      return;
    }
    const chunks: Blob[] = [];
    const next = new MediaRecorder(stream);
    recorder.current = next;
    next.ondataavailable = (e) => chunks.push(e.data);
    next.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      setRecording(false);
      void send(new Blob(chunks, { type: next.mimeType }));
    };
    next.start();
    setRecording(true);
    setTimeout(() => next.state === "recording" && next.stop(), MAX_RECORDING_MS);
  };

  return (
    <section className="card space-y-3">
      <h2 className="text-base font-semibold text-white">{t("ask_title")}</h2>
      <button
        type="button"
        onClick={toggleRecording}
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
        <div role="status" className="space-y-2 rounded-xl bg-slate-950 p-3 text-sm leading-relaxed">
          <p dir="auto" className="text-slate-400">{answer.question}</p>
          <p dir="auto" className="text-slate-100">{answer.answer_text}</p>
          {answer.audio_base64 && (
            <audio controls autoPlay className="w-full" src={`data:${answer.mime_type};base64,${answer.audio_base64}`} />
          )}
        </div>
      )}
    </section>
  );
}
