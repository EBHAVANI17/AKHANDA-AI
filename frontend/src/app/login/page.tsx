"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Notice } from "@/components/ui";
import { useApp, type TextKey } from "@/lib/app-state";
import { AuthError, resetPassword, sendResetCode, signIn, signUp } from "@/lib/auth";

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
  const { t, refreshUser, profile } = useApp();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("sign_in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TextKey | null>(null);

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
      const user = await refreshUser();
      if (user) router.push(user.role === "admin" ? "/admin" : "/app");
      else setError("error_busy");
    } catch (err) {
      setError(authErrorKey(err, mode));
    } finally {
      setBusy(false);
    }
  };

  const isNew = mode === "sign_up" || mode === "reset";
  return (
    <div className="mx-auto max-w-md space-y-4" key={profile.language}>
      <h1 className="text-2xl font-bold text-white">{t(TITLES[mode])}</h1>
      <form onSubmit={submit} className="card space-y-4">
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
            {isNew && <span className="block text-sm text-slate-400">{t("password_rule")}</span>}
          </label>
        )}
        {error && <Notice tone="bad">{t(error)}</Notice>}
        <button type="submit" disabled={busy} className="btn-main w-full">
          {busy && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />}
          {t(BUTTONS[mode])}
        </button>
        {mode === "sign_in" && (
          <button type="button" onClick={() => go("forgot")} className="min-h-11 w-full text-sm text-slate-300 underline">
            {t("forgot_password")}
          </button>
        )}
      </form>
      <button type="button" onClick={() => go(mode === "sign_in" ? "sign_up" : "sign_in")} className="btn-soft w-full">
        {t(mode === "sign_in" ? "sign_up" : "sign_in")}
      </button>
      <Link href="/app" className="block min-h-11 py-3 text-center text-sm text-slate-300 underline">
        {t("continue_guest")}
      </Link>
    </div>
  );
}
