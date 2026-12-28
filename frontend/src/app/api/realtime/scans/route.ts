import { NextResponse } from "next/server";
import { createRealtime, rawSql } from "@neon/realtime/server";

export interface LiveScanRow {
  id: string;
  product_name: string;
  brand: string | null;
  source: string;
  verdict: string;
  health_score: number;
  llm_provider: string;
  created_at: string;
}

function getDbNameFromUrl(urlStr: string | undefined): string {
  if (!urlStr) return "neondb";
  try {
    const parsed = new URL(urlStr);
    return parsed.pathname.replace(/^\//, "") || "neondb";
  } catch {
    return "neondb";
  }
}

export async function POST() {
  const secret = process.env.NEON_REALTIME_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "NEON_REALTIME_SECRET not configured" }, { status: 500 });
  }

  const realtime = createRealtime({
    secret,
    db: getDbNameFromUrl(process.env.DATABASE_URL),
  });

  const query = rawSql<LiveScanRow>(
    `SELECT id, product_name, brand, source, verdict, health_score, llm_provider, created_at
     FROM akhanda_live_scans
     ORDER BY created_at DESC
     LIMIT 10`
  );

  const sealed = await realtime.seal({ query });
  return NextResponse.json(sealed);
}
