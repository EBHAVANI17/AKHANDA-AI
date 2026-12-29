"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Loader2, LogIn } from "@/components/icons";
import { Family } from "@/components/FoodArc";
import { Notice } from "@/components/ui";
import { useApp, type TextKey } from "@/lib/app-state";
import { AuthError, resetPassword, sendResetCode, signIn, signInWithGoogle, signUp } from "@/lib/auth";

type Mode = "sign_in" | "sign_up" | "forgot" | "reset";

const TITLES: Record<Mode, TextKey> = {
  sign_in: "sign_in",
  sign_up: "sign_up",
  forgot: "forgot_password",
  reset: "new_password",
};
const BUTTONS: Record<Mode, TextKey> = { sign_in: "sign_in", sign_up: "sign_up", forgot: "send_code", reset: "save_password" };

function authErrorKey(err: unknown, mode: Mode): TextKey {
  if (!(err instanceof AuthError)) return "error_connection";
  if (err.status === 429) return "error_limit";
  if (err.status >= 500) return "error_busy";
  if (mode === "sign_in" && (err.status === 401 || err.code === "INVALID_EMAIL")) return "wrong_login";
  if (err.code.startsWith("USER_ALREADY_EXISTS")) return "email_taken";
  if (err.code.startsWith("PASSWORD_TOO")) return "password_rule";
  if (mode === "reset") return "wrong_code";
  return "error_general";
}

export default function LoginPage() {
  const { t, user, refreshUser, profile } = useApp();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("sign_in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TextKey | null>(null);

  useEffect(() => {
    if (user) router.replace(user.role === "admin" ? "/admin" : "/home");
  }, [user, router]);

  const google = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle(); // stays busy: the browser is leaving this page
    } catch (err) {
      setError(err instanceof AuthError && err.status < 500 ? "google_failed" : "error_connection");
      setBusy(false);
    }
  };

  const go = (next: Mode) => {
    setMode(next);
    setPassword("");
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === "forgot") {
        await sendResetCode(email);
        go("reset");
        return;
      }
      if (mode === "sign_up") await signUp(name.trim(), email, password);
      else {
        if (mode === "reset") await resetPassword(email, code.trim(), password);
        await signIn(email, password);
      }
      if (!(await refreshUser())) setError("error_busy");
    } catch (err) {
      setError(authErrorKey(err, mode));
    } finally {
      setBusy(false);
    }
  };

  const isNew = mode === "sign_up" || mode === "reset";
  return (
    <div className="mx-auto grid max-w-5xl items-stretch lg:grid-cols-2 lg:overflow-hidden lg:rounded-3xl lg:border lg:border-line lg:bg-white lg:shadow-lift" key={profile.language}>
      <aside aria-hidden className="panel hidden rounded-none! flex-col items-center justify-center gap-8 p-10 text-center lg:flex">
        <Family className="relative isolate aspect-square w-96 max-w-full" />
        <p className="text-3xl font-semibold leading-tight">{t("home_title")}</p>
      </aside>
      <div className="enter mx-auto w-full max-w-md space-y-4 lg:px-6 lg:py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{t(TITLES[mode])}</h1>
      {(mode === "sign_in" || mode === "sign_up") && (
        <>
          <button type="button" disabled={busy} onClick={google} className="btn-soft w-full">
            <LogIn className="h-5 w-5" aria-hidden />
            {t("sign_in_google")}
          </button>
          <p className="text-center text-sm text-muted">{t("or_email")}</p>
        </>
      )}
      <form onSubmit={submit} className="card space-y-4 lg:border-0 lg:p-0 lg:shadow-none">
        {mode === "reset" && <Notice>{t("code_sent")}</Notice>}
        {mode === "sign_up" && (
          <label className="block space-y-1">
            <span>{t("your_name")}</span>
            <input required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="field" />
          </label>
        )}
        <label className="block space-y-1">
          <span>{t("email")}</span>
          <input type="email" required autoComplete="email" dir="ltr" value={email} readOnly={mode === "reset"} onChange={(e) => setEmail(e.target.value)} className="field" />
        </label>
        {mode === "reset" && (
          <label className="block space-y-1">
            <span>{t("email_code")}</span>
            <input required inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={10} value={code} onChange={(e) => setCode(e.target.value)} className="field" />
          </label>
        )}
        {mode !== "forgot" && (
          <label className="block space-y-1">
            <span>{t(mode === "reset" ? "new_password" : "password")}</span>
            <input
              type="password"
              required
              minLength={isNew ? 8 : undefined}
              maxLength={128}
              autoComplete={isNew ? "new-password" : "current-password"}
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field"
            />
            {isNew && <span className="block text-sm text-muted">{t("password_rule")}</span>}
          </label>
        )}
        {error && <Notice tone="bad">{t(error)}</Notice>}
        <button type="submit" disabled={busy} className="btn-main w-full">
          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
          {t(BUTTONS[mode])}
        </button>
        {mode === "sign_in" && (
          <button type="button" onClick={() => go("forgot")} className="min-h-11 w-full text-sm text-muted underline">
            {t("forgot_password")}
          </button>
        )}
      </form>
      <button type="button" onClick={() => go(mode === "sign_in" ? "sign_up" : "sign_in")} className="btn-soft w-full">
        {t(mode === "sign_in" ? "sign_up" : "sign_in")}
      </button>
      <Link href="/app" className="block min-h-11 py-3 text-center text-sm text-muted underline">
        {t("continue_guest")}
      </Link>
      </div>
    </div>
  );
}
