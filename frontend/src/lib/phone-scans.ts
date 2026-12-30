import { useSyncExternalStore } from "react";
import type { AnalysisResponse, ScanSummary } from "./types";

/** Scans made without an account, and the marked packs. Both stay on this phone; see the privacy page. */
const SCANS = "akhanda_scans";
const SAVED = "akhanda_saved";
const MOST = 30;
const PREFIX = "phone-";

interface PhoneScan {
  id: string;
  created_at: string;
  result: AnalysisResponse;
}

const listeners = new Set<() => void>();
const cache = new Map<string, { text: string | null; value: unknown[] }>();

/** The same array until the stored text changes, as React asks of a store. */
function read<T>(key: string): T[] {
  let text: string | null = null;
  try {
    text = localStorage.getItem(key);
  } catch {
    // storage is blocked: nothing was kept
  }
  const old = cache.get(key);
  if (old && old.text === text) return old.value as T[];
  let value: unknown = [];
  try {
    value = JSON.parse(text ?? "[]");
  } catch {
    // unreadable storage counts as empty
  }
  const list = Array.isArray(value) ? value : [];
  cache.set(key, { text, value: list });
  return list as T[];
}

function write(key: string, value: unknown[]): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    return false; // full or blocked
  }
  listeners.forEach((tell) => tell());
  return true;
}

function subscribe(tell: () => void) {
  listeners.add(tell);
  window.addEventListener("storage", tell);
  return () => {
    listeners.delete(tell);
    window.removeEventListener("storage", tell);
  };
}

export const onPhone = (id: string) => id.startsWith(PREFIX);

/** Keeps a guest's scan and gives it an id. `replaces` is the scan this one corrects. */
export function keepOnPhone(result: AnalysisResponse, replaces?: string | null): AnalysisResponse {
  const id = `${PREFIX}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const kept = { ...result, scan_id: id };
  // The text of the whole label is long and only needed while correcting
  const slim = { ...kept, product: { ...kept.product, raw_ocr_text: null, vision_segments: [] } };
  let list = [{ id, created_at: new Date().toISOString(), result: slim }, ...read<PhoneScan>(SCANS).filter((s) => s.id !== replaces)].slice(0, MOST);
  while (!write(SCANS, list)) {
    if (list.length === 1) return result;
    list = list.slice(0, Math.ceil(list.length / 2)); // full: let the oldest go
  }
  if (replaces && read<string>(SAVED).includes(replaces)) write(SAVED, read<string>(SAVED).map((s) => (s === replaces ? id : s)));
  return kept;
}

export const phoneScan = (id: string) => read<PhoneScan>(SCANS).find((s) => s.id === id)?.result ?? null;

export function forgetScan(id: string) {
  write(SCANS, read<PhoneScan>(SCANS).filter((s) => s.id !== id));
  write(SAVED, read<string>(SAVED).filter((s) => s !== id));
}

export function forgetAll() {
  write(SCANS, []);
  write(SAVED, []);
}

export function toggleSaved(id: string) {
  const saved = read<string>(SAVED);
  write(SAVED, saved.includes(id) ? saved.filter((s) => s !== id) : [id, ...saved]);
}

const NONE: never[] = [];
const useStored = <T,>(key: string) => useSyncExternalStore(subscribe, () => read<T>(key), () => NONE as T[]);

export const useSaved = () => useStored<string>(SAVED);

export function usePhoneScans(): ScanSummary[] {
  return useStored<PhoneScan>(SCANS).map(({ id, created_at, result }) => ({
    id,
    created_at,
    product_name: result.product.product_name,
    brand: result.product.brand ?? null,
    verdict: result.report.overall_verdict,
    health_score: result.report.health_score,
  }));
}
