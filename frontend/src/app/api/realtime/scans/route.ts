import { NextRequest, NextResponse } from "next/server";
import { createRealtime, rawSql } from "@neon/realtime/server";

export interface LiveScanRow {
  id: string;
  product_name: string;
  verdict: string;
  health_score: number | null;
  created_at: string;
}

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

/** Hands out a live query over everyone's scans, so only admins may have it. */
export async function POST(request: NextRequest) {
  const me = await fetch(`${API_BASE}/api/me`, {
    headers: { authorization: request.headers.get("authorization") ?? "" },
    cache: "no-store",
  }).catch(() => null);
  const user = me?.ok ? await me.json() : null;
  if (user?.role !== "admin") return NextResponse.json({ error: "Admin access required" }, { status: 403 });

  const secret = process.env.NEON_REALTIME_SECRET;
  const databaseUrl = process.env.DATABASE_URL;
  if (!secret || !databaseUrl) return NextResponse.json({ error: "Realtime is not configured" }, { status: 503 });

  const realtime = createRealtime({ secret, db: new URL(databaseUrl).pathname.slice(1) });
  const query = rawSql<LiveScanRow>(
    `SELECT id, product_name, verdict, health_score, created_at
     FROM scanner.scans ORDER BY created_at DESC LIMIT 10`
  );
  return NextResponse.json(await realtime.seal({ query }));
}
