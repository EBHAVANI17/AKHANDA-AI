import type { LanguageCode } from "./languages";

/** Reads text with the phone's own voice. False when the phone has no voice for the language. */
export function speakOnDevice(text: string, language: LanguageCode, onEnd: () => void): boolean {
  if (!("speechSynthesis" in window)) return false;
  const base = language === "od-IN" ? "or" : language.split("-")[0];
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().split(/[-_]/)[0] === base);
  const voice = voices.find((v) => /in$/i.test(v.lang)) ?? voices[0];
  if (!voice) return false;
  const speech = new SpeechSynthesisUtterance(text);
  speech.voice = voice;
  speech.lang = voice.lang;
  speech.onend = speech.onerror = onEnd;
  speechSynthesis.cancel();
  speechSynthesis.speak(speech);
  return true;
}

/** Call inside a tap: phones load their voices late, and only allow sound that starts from a tap. */
export function prepareDeviceVoice() {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.getVoices();
  speechSynthesis.speak(new SpeechSynthesisUtterance(""));
}

export function stopDeviceVoice() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}
