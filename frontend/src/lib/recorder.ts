"use client";

import { useEffect, useRef, useState } from "react";

const MAX_RECORDING_MS = 30_000; // the speech service refuses longer clips

/** Records one voice question. `keep`: what was said so far still counts when the box closes, as when a scan finishes. */
export function useRecorder(onDone: (clip: Blob) => void, onBlocked: () => void, keep = false) {
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(
    () => () => {
      const last = recorder.current;
      if (last?.state !== "recording") return;
      if (!keep) last.onstop = () => last.stream.getTracks().forEach((track) => track.stop());
      last.stop();
    },
    [keep]
  );

  const toggle = async () => {
    if (recording) {
      recorder.current?.stop();
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      onBlocked();
      return;
    }
    const chunks: Blob[] = [];
    const next = new MediaRecorder(stream);
    recorder.current = next;
    next.ondataavailable = (e) => chunks.push(e.data);
    next.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      setRecording(false);
      done.current(new Blob(chunks, { type: next.mimeType }));
    };
    next.start();
    setRecording(true);
    setTimeout(() => next.state === "recording" && next.stop(), MAX_RECORDING_MS);
  };

  return { recording, toggle };
}
