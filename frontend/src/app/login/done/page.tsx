"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Busy, Notice } from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { finishGoogleSignIn } from "@/lib/auth";

/** Google sends the user back here. */
export default function GoogleReturnPage() {
  const { t, user, refreshUser } = useApp();
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const started = useRef(false); // the one-time code must be used only once

  useEffect(() => {
    if (user) router.replace(user.role === "admin" ? "/admin" : "/home");
    // Waits for the first session check, so that its "guest" answer cannot arrive after the sign-in
    if (user !== null || started.current) return;
    started.current = true;
    finishGoogleSignIn()
      .then(refreshUser)
      .then((next) => setFailed(!next))
      .catch(() => setFailed(true));
  }, [user, refreshUser, router]);

  if (!failed) return <Busy label={t("google_finishing")} />;
  return (
    <div className="mx-auto max-w-md space-y-4">
      <Notice tone="bad">{t("google_failed")}</Notice>
      <Link href="/login" className="btn-main w-full">
        {t("sign_in")}
      </Link>
      <Link href="/app" className="btn-soft w-full">
        {t("continue_guest")}
      </Link>
    </div>
  );
}
