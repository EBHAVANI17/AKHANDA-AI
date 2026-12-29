"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, LogOut, Plus, Trash2, X } from "lucide-react";
import { FOODS } from "@/components/ReportView";
import { Both, Notice } from "@/components/ui";
import { deleteMyData, downloadJson, exportMyData, recordConsent } from "@/lib/api";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import { signOut } from "@/lib/auth";
import type { HealthGoal } from "@/lib/types";

const GOALS: { id: HealthGoal; label: TextKey }[] = [
  { id: "general_wellness", label: "goal_general" },
  { id: "low_sugar", label: "goal_low_sugar" },
  { id: "diabetes_metabolic", label: "goal_diabetes" },
  { id: "hormonal_pcos", label: "goal_pcos" },
  { id: "skin_acne_sensitive", label: "goal_skin" },
  { id: "gut_preservative_sensitive", label: "goal_gut" },
];
const MAX_FOODS = 20;

export default function ProfilePage() {
  const { t, profile, updateProfile, user, refreshUser } = useApp();
  const [other, setOther] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ tone: "good" | "bad"; key: TextKey } | null>(null);
  const { goals, sensitivities } = profile;

  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  const attempt = async (work: () => Promise<unknown>, done?: TextKey) => {
    setMessage(null);
    try {
      await work();
      if (done) setMessage({ tone: "good", key: done });
    } catch (err) {
      setMessage({ tone: "bad", key: errorKey(err) });
    }
  };

  const setConsent = (granted: boolean) => {
    updateProfile({ share_health_with_ai: granted });
    if (user) void attempt(() => recordConsent(granted));
  };

  const custom = sensitivities.filter((s) => !FOODS.some((f) => f.value === s));
  const needsAi = !profile.share_health_with_ai && custom.some((s) => /[^\x00-\x7f]/.test(s));

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-white">{t("profile_title")}</h1>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold text-white">{t("avoid_title")}</h2>
        <p className="text-sm text-slate-300">{t("avoid_help")}</p>
        <div className="flex flex-wrap gap-2">
          {FOODS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={sensitivities.includes(value)}
              onClick={() => updateProfile({ sensitivities: toggle(sensitivities, value) })}
              className={`chip ${sensitivities.includes(value) ? "chip-on" : ""}`}
            >
              <Both k={label} />
            </button>
          ))}
          {custom.map((value) => (
            <button key={value} type="button" aria-label={`${t("delete")}: ${value}`} onClick={() => updateProfile({ sensitivities: toggle(sensitivities, value) })} className="chip chip-on">
              {value}
              <X className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const value = other.trim();
            if (value && !sensitivities.includes(value)) updateProfile({ sensitivities: [...sensitivities, value] });
            setOther("");
          }}
        >
          <input value={other} maxLength={60} onChange={(e) => setOther(e.target.value)} placeholder={t("avoid_other")} aria-label={t("avoid_other")} className="field min-w-0 flex-1" />
          <button type="submit" disabled={!other.trim() || sensitivities.length >= MAX_FOODS} aria-label={t("add")} className="btn-soft shrink-0">
            <Plus className="h-5 w-5" aria-hidden />
          </button>
        </form>
        {needsAi && <Notice tone="bad">{t("avoid_script_note")}</Notice>}
      </section>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold text-white">{t("goals_title")}</h2>
        <div className="flex flex-wrap gap-2">
          {GOALS.map(({ id, label }) => (
            <button key={id} type="button" aria-pressed={goals.includes(id)} onClick={() => updateProfile({ goals: toggle(goals, id) })} className={`chip ${goals.includes(id) ? "chip-on" : ""}`}>
              {t(label)}
            </button>
          ))}
        </div>
        <p className="text-sm text-slate-400">{t("saved_on_phone")}</p>
      </section>

      <section className="card">
        <label className="flex min-h-12 cursor-pointer items-start justify-between gap-4">
          <span>
            <span className="block text-base font-semibold text-white">{t("consent_title")}</span>
            <span className="mt-1 block text-sm leading-relaxed text-slate-300">{t("consent_text")}</span>
          </span>
          <input type="checkbox" role="switch" checked={profile.share_health_with_ai} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-7 w-7 shrink-0 accent-emerald-500" />
        </label>
      </section>

      {message && <Notice tone={message.tone}>{t(message.key)}</Notice>}

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold text-white">{t("account")}</h2>
        {user ? (
          <>
            <p className="text-slate-200">
              <bdi>{user.email}</bdi>
            </p>
            {user.role === "admin" && (
              <Link href="/admin" className="btn-soft w-full">
                Admin
              </Link>
            )}
            <button type="button" onClick={() => attempt(() => signOut().then(refreshUser))} className="btn-soft w-full">
              <LogOut className="h-5 w-5" aria-hidden />
              {t("sign_out")}
            </button>
          </>
        ) : (
          user === null && (
            <Link href="/login" className="btn-main w-full">
              {t("sign_in")}
            </Link>
          )
        )}
      </section>

      {user && (
        <section className="card space-y-3">
          <h2 className="text-lg font-semibold text-white">{t("my_data")}</h2>
          <button type="button" onClick={() => attempt(async () => downloadJson(await exportMyData(), "akhanda-data.json"))} className="btn-soft w-full">
            <Download className="h-5 w-5" aria-hidden />
            {t("download_data")}
          </button>
          {confirming ? (
            <div className="space-y-3">
              <Notice tone="bad">{t("delete_question")}</Notice>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setConfirming(false)} className="btn-soft">
                  {t("cancel")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirming(false);
                    void attempt(deleteMyData, "data_deleted");
                  }}
                  className="btn-danger"
                >
                  {t("delete")}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="btn-danger w-full">
              <Trash2 className="h-5 w-5" aria-hidden />
              {t("delete_data")}
            </button>
          )}
        </section>
      )}

      <Link href="/privacy" className="inline-block min-h-11 py-3 text-sm text-slate-300 underline">
        {t("privacy")}
      </Link>
    </div>
  );
}
