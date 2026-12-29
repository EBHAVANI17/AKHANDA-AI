"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import english from "@/i18n/en-IN.json";
import { ApiError, fetchMe, setSignedIn, translateTexts } from "./api";
import { getAccount, getToken } from "./auth";
import { LANGUAGES, RTL, type LanguageCode } from "./languages";
import type { AppUser, UserProfile } from "./types";

export type TextKey = keyof typeof english;
type Texts = Record<TextKey, string>;

const PROFILE_KEY = "akhanda_profile";
export const DEFAULT_PROFILE: UserProfile = {
  goals: ["general_wellness"],
  sensitivities: [],
  age_group: null,
  health_asked: false,
  language: "en-IN",
  share_health_with_ai: false,
};

interface AppState {
  /** False until the saved profile has been read, so that nothing is scanned without the user's allergies. */
  ready: boolean;
  profile: UserProfile;
  updateProfile: (changes: Partial<UserProfile>) => void;
  t: (key: TextKey) => string;
  /** The English text, or null when the screen is already in English */
  en: (key: TextKey) => string | null;
  /** undefined while checking, null for guests */
  user: AppUser | null | undefined;
  refreshUser: () => Promise<AppUser | null>;
}

const Context = createContext<AppState | null>(null);

function loadProfile(): UserProfile {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null") as Partial<UserProfile> | null;
    const profile = { ...DEFAULT_PROFILE, ...saved };
    if (saved && LANGUAGES.some((l) => l.code === profile.language)) return profile;
  } catch {
    // unreadable storage: fall through to a fresh profile
  }
  const wanted = navigator.languages.map((l) => l.split("-")[0]);
  const match = wanted.flatMap((w) => LANGUAGES.filter((l) => l.code.split("-")[0] === (w === "or" ? "od" : w)))[0];
  return { ...DEFAULT_PROFILE, language: match?.code ?? "en-IN" };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [texts, setTexts] = useState<Partial<Texts>>(english);
  const [user, setUser] = useState<AppUser | null | undefined>(undefined);
  const loaded = useRef(false);
  const { language } = profile;

  const refreshUser = useCallback(async () => {
    let next: AppUser | null = null;
    try {
      const hasSession = Boolean(await getToken());
      setSignedIn(hasSession);
      if (hasSession) {
        const [me, account] = await Promise.all([fetchMe(), getAccount().catch(() => null)]);
        next = { ...me, name: account?.name };
      }
    } catch {
      setSignedIn(false); // scanning as a guest still works
    }
    setUser(next);
    return next;
  }, []);

  useEffect(() => {
    loaded.current = true;
    // The saved profile exists only in the browser, so it can be read only after the page has loaded
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProfile(loadProfile());
    setReady(true);
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    let active = true;
    document.documentElement.lang = language.split("-")[0].replace("od", "or");
    document.documentElement.dir = RTL.includes(language) ? "rtl" : "ltr";
    import(`@/i18n/${language}.json`)
      .then((file) => active && setTexts(file.default))
      .catch(() => active && setTexts(english));
    return () => {
      active = false;
    };
  }, [language]);

  const updateProfile = useCallback((changes: Partial<UserProfile>) => {
    // A change made before the saved profile was read must add to it, not replace the saved allergies
    const saved = loaded.current ? null : loadProfile();
    setProfile((old) => {
      const next = { ...(saved ?? old), ...changes };
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
      } catch {
        // private browsing: the choice lasts until the page closes
      }
      return next;
    });
  }, []);

  const t = useCallback((key: TextKey) => texts[key] ?? english[key], [texts]);
  const en = useCallback((key: TextKey) => (language === "en-IN" ? null : english[key]), [language]);
  const value = useMemo(
    () => ({ ready, profile, updateProfile, t, en, user, refreshUser }),
    [ready, profile, updateProfile, t, en, user, refreshUser]
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useApp(): AppState {
  const state = useContext(Context);
  if (!state) throw new Error("useApp needs AppProvider");
  return state;
}

export function errorKey(error: unknown, photo = false): TextKey {
  const status = error instanceof ApiError ? error.status : -1;
  if (status === 0) return "error_connection";
  if (status === 404) return "error_barcode";
  if (status === 429) return "error_limit";
  if (status === 502) return photo ? "error_photo" : "error_barcode";
  if (status === 503) return "error_busy";
  if (photo && (status === -1 || (status >= 400 && status < 500))) return "error_file";
  return "error_general";
}

/** Translates English report text into the user's language; shows English until it arrives. */
export function useTranslated(texts: string[], language: LanguageCode) {
  const [done, setDone] = useState<{ language: LanguageCode; key: string; map: Map<string, string>; complete: boolean }>();
  const key = JSON.stringify(texts);
  const needed = language !== "en-IN" && key !== "[]";

  useEffect(() => {
    if (!needed) return;
    let active = true;
    const wanted = JSON.parse(key) as string[];
    translateTexts(wanted, language)
      .then((map) => active && setDone({ language, key, map, complete: wanted.every((text) => !text.trim() || map.has(text)) }))
      .catch(() => active && setDone({ language, key, map: new Map(), complete: false }));
    return () => {
      active = false;
    };
  }, [key, language, needed]);

  const current = done?.language === language && done.key === key ? done : undefined;
  const status = !needed ? "idle" : !current ? "working" : current.complete ? "idle" : "failed";
  const map = needed && done?.language === language ? done.map : undefined;
  return { tr: (text: string) => map?.get(text) ?? text, status };
}
