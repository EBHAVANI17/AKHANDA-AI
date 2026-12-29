"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Radio } from "lucide-react";
import { createRealtimeClient, type SealedLiveQuery } from "@neon/realtime/client";
import { RealtimeProvider, useLiveQuery } from "@neon/realtime-react";
import { getToken } from "@/lib/auth";
import type { LiveScanRow } from "@/app/api/realtime/scans/route";

async function fetchSealedScans(): Promise<SealedLiveQuery<LiveScanRow>> {
  const res = await fetch("/api/realtime/scans", {
    method: "POST",
    headers: { Authorization: `Bearer ${await getToken()}` },
  });
  if (!res.ok) {
    throw new Error(`Failed to seal live query (${res.status})`);
  }
  return res.json();
}

function LiveScanList({ initialSealed }: { initialSealed: SealedLiveQuery<LiveScanRow> }) {
  const refreshQuery = useCallback(() => fetchSealedScans(), []);
  const { data, status, error } = useLiveQuery(initialSealed, { refreshQuery });

  if (status === "error") {
    return <p className="text-xs text-rose-300">Realtime error: {error?.message}</p>;
  }
  if (!data || data.length === 0) {
    return <p className="text-xs text-slate-400">Connected. New scans appear here.</p>;
  }

  return (
    <ul className="space-y-1.5 text-xs">
      {data.map((row) => (
        <li
          key={row.id}
          className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2"
        >
          <span className="truncate font-medium text-slate-200">{row.product_name}</span>
          <span className="shrink-0 text-slate-400">
            {row.health_score === null ? "Not scored" : `${row.health_score}/100`} · {row.verdict.replaceAll("_", " ")}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function NeonLiveFeed() {
  const realtimeUrl = process.env.NEXT_PUBLIC_NEON_REALTIME_URL;
  const [sealed, setSealed] = useState<SealedLiveQuery<LiveScanRow> | null>(null);
  const [initError, setInitError] = useState<string | null>(null);

  const client = useMemo(
    () => (realtimeUrl ? createRealtimeClient({ url: realtimeUrl }) : null),
    [realtimeUrl]
  );

  useEffect(() => {
    if (!realtimeUrl) return;
    let active = true;
    fetchSealedScans()
      .then((q) => {
        if (active) setSealed(q);
      })
      .catch((err) => {
        if (active) setInitError(err instanceof Error ? err.message : "Realtime unavailable");
      });
    return () => {
      active = false;
    };
  }, [realtimeUrl]);

  if (!realtimeUrl || !client) return null;

  return (
    <div className="card">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-emerald-300">
        <Radio className="h-3.5 w-3.5" />
        Live scans (Neon Realtime)
      </div>
      {initError ? (
        <p className="text-xs text-amber-300">{initError}</p>
      ) : sealed ? (
        <RealtimeProvider client={client}>
          <LiveScanList initialSealed={sealed} />
        </RealtimeProvider>
      ) : (
        <p className="text-xs text-slate-400">Connecting…</p>
      )}
    </div>
  );
}
