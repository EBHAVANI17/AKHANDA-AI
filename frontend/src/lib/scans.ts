import { useCallback, useEffect, useMemo, useState } from "react";
import { deleteScan, fetchScan, fetchScans } from "./api";
import { errorKey, useApp, type TextKey } from "./app-state";
import { forgetScan, onPhone, phoneScan, usePhoneScans } from "./phone-scans";
import type { ScanSummary } from "./types";

/** The account's scans and those kept on this phone, newest first. `scans` is null while the account is being read. */
export function useScans() {
  const { user } = useApp();
  const phone = usePhoneScans();
  const [account, setAccount] = useState<ScanSummary[] | null>(null);
  const [error, setError] = useState<TextKey | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetchScans()
      .then((list) => active && (setAccount(list), setError(null)))
      .catch((err) => active && setError(errorKey(err)));
    return () => {
      active = false;
    };
  }, [user]);

  const remove = useCallback((id: string) => {
    setError(null);
    if (onPhone(id)) return forgetScan(id);
    deleteScan(id)
      .then(() => {
        forgetScan(id); // its mark
        setAccount((old) => old?.filter((s) => s.id !== id) ?? null);
      })
      .catch((err) => setError(errorKey(err)));
  }, []);

  const waiting = user === undefined || (user && !account && !error);
  const scans = useMemo(
    () => (waiting ? null : [...(user ? (account ?? []) : []), ...phone].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))),
    [waiting, user, account, phone]
  );
  return { scans, error, remove, someOnPhone: phone.length > 0 };
}

export async function readScan(id: string) {
  if (!onPhone(id)) return fetchScan(id);
  const found = phoneScan(id);
  if (!found) throw new Error("This scan is no longer on this phone");
  return found;
}
