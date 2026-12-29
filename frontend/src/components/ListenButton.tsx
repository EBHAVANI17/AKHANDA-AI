"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Square, Volume2 } from "@/components/icons";
import { speak } from "@/lib/api";
import { errorKey, useApp } from "@/lib/app-state";
import type { LanguageCode } from "@/lib/languages";
import { prepareDeviceVoice, speakOnDevice, stopDeviceVoice } from "@/lib/speech";
import { Notice } from "./ui";

export function ListenButton({ text, language }: { text: string; language: LanguageCode }) {
  const { t } = useApp();
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const [error, setError] = useState<ReturnType<typeof errorKey> | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const loaded = useRef<string | null>(null);
  const turn = useRef(0); // a voice that arrives after the text or language changed must stay silent

  useEffect(() => {
    loaded.current = null;
    const turns = turn;
    return () => {
      turns.current++;
      player.current?.pause();
      stopDeviceVoice();
      setState("idle");
    };
  }, [text, language]);

  const toggle = async () => {
    if (state === "playing") {
      player.current?.pause();
      stopDeviceVoice();
      setState("idle");
      return;
    }
    setError(null);
    setState("loading");
    const mine = turn.current;
    // Created inside the tap: iPhones only allow sound that starts from a tap
    const audio = (player.current ??= new Audio());
    prepareDeviceVoice();
    audio.onended = () => setState("idle");
    try {
      const voice = loaded.current ?? (await speak(text, language));
      if (mine !== turn.current) return;
      loaded.current = voice;
      audio.src = loaded.current;
      await audio.play();
      setState("playing");
    } catch (err) {
      if (mine !== turn.current) return;
      // Our voice service is down or out of credits: the phone can often read it instead
      if (speakOnDevice(text, language, () => setState("idle"))) {
        setState("playing");
        return;
      }
      setError(errorKey(err));
      setState("idle");
    }
  };

  return (
    <div className="space-y-2">
      <button type="button" onClick={toggle} disabled={state === "loading"} className="btn-main w-full">
        {state === "loading" ? (
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        ) : state === "playing" ? (
          <Square className="h-5 w-5" aria-hidden />
        ) : (
          <Volume2 className="h-5 w-5" aria-hidden />
        )}
        {state === "playing" ? t("stop") : t("listen")}
      </button>
      {error && <Notice tone="bad">{t(error)}</Notice>}
    </div>
  );
}
