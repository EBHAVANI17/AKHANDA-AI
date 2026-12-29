"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Square, Volume2 } from "@/components/icons";
import { speak } from "@/lib/api";
import { errorKey, useApp } from "@/lib/app-state";
import type { LanguageCode } from "@/lib/languages";
import { Notice } from "./ui";

export function ListenButton({ text, language }: { text: string; language: LanguageCode }) {
  const { t } = useApp();
  const [state, setState] = useState<"idle" | "loading" | "playing">("idle");
  const [error, setError] = useState<ReturnType<typeof errorKey> | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const loaded = useRef<string | null>(null);

  useEffect(() => {
    loaded.current = null;
    return () => player.current?.pause();
  }, [text, language]);

  const toggle = async () => {
    if (state === "playing") {
      player.current?.pause();
      setState("idle");
      return;
    }
    setError(null);
    setState("loading");
    // Created inside the tap: iPhones only allow sound that starts from a tap
    const audio = (player.current ??= new Audio());
    audio.onended = () => setState("idle");
    try {
      loaded.current ??= await speak(text, language);
      audio.src = loaded.current;
      await audio.play();
      setState("playing");
    } catch (err) {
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
