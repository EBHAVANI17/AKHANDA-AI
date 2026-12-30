"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, LogOut, Trash2 } from "@/components/icons";
import { ConditionsField, FoodsField, GoalsField, WhoField } from "@/components/HealthFields";
import { Notice } from "@/components/ui";
import { deleteMyData, downloadJson, exportMyData, recordConsent } from "@/lib/api";
import { DEFAULT_PROFILE, errorKey, useApp, type TextKey } from "@/lib/app-state";
import { signOut } from "@/lib/auth";
import { forgetAll } from "@/lib/phone-scans";

export default function ProfilePage() {
  const { t, profile, updateProfile, user, refreshUser } = useApp();
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<{ tone: "good" | "bad"; key: TextKey } | null>(null);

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

  return (
    <div className="enter mx-auto max-w-4xl space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{t("profile_title")}</h1>

      <p className="leading-relaxed text-muted">
        {t("health_intro")} {t("health_note")}
      </p>
      <WhoField />
      <ConditionsField />
      <FoodsField />
      <GoalsField />

      <section className="card">
        <label className="flex min-h-12 cursor-pointer items-start justify-between gap-4">
          <span>
            <span className="block text-base font-semibold text-ink">{t("consent_title")}</span>
            <span className="mt-1 block text-sm leading-relaxed text-muted">{t("consent_text")} {t("consent_health")}</span>
          </span>
          <input type="checkbox" role="switch" checked={profile.share_health_with_ai} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-7 w-7 shrink-0 accent-brand" />
        </label>
      </section>

      {message && <Notice tone={message.tone}>{t(message.key)}</Notice>}

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold text-ink">{t("account")}</h2>
        {user ? (
          <>
            <p className="text-body">
              {user.name && <bdi className="block font-semibold text-ink">{user.name}</bdi>}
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

      {user !== undefined && (
        <section className="card space-y-3">
          <h2 className="text-lg font-semibold text-ink">{t("my_data")}</h2>
          <p className="text-sm text-muted">{t("scans_on_phone")}</p>
          {user && (
            <button type="button" onClick={() => attempt(async () => downloadJson(await exportMyData(), "akhanda-data.json"))} className="btn-soft w-full">
              <Download className="h-5 w-5" aria-hidden />
              {t("download_data")}
            </button>
          )}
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
                    void attempt(async () => {
                      if (user) await deleteMyData();
                      forgetAll();
                      // The answers on this phone go too; the language stays, and the questions are not asked again
                      updateProfile({ ...DEFAULT_PROFILE, language: profile.language, health_asked: true });
                    }, "data_deleted");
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

      <Link href="/privacy" className="inline-block min-h-11 py-3 text-sm text-muted underline">
        {t("privacy")}
      </Link>
    </div>
  );
}
