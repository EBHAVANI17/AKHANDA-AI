import { Pool } from "pg";
import { attachDatabasePool } from "@neon/functions";
import { createRemoteJWKSet, jwtVerify } from "jose";

const connectionString = process.env.DATABASE_URL?.replace("sslmode=require", "sslmode=verify-full");
const pool = connectionString ? new Pool({ connectionString, max: 5 }) : null;
if (pool) {
  attachDatabasePool(pool);
}

const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
const authBaseUrl = process.env.NEON_AUTH_BASE_URL;
const jwks = jwksUrl ? createRemoteJWKSet(new URL(jwksUrl)) : null;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "authorization, content-type",
    },
  });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "authorization, content-type",
        },
      });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    if (path === "/" || path === "/health") {
      let pgOk = false;
      let dbName: string | null = null;
      if (pool) {
        try {
          const res = await pool.query("SELECT current_database() AS db");
          pgOk = true;
          dbName = res.rows[0]?.db ?? null;
        } catch {
          pgOk = false;
        }
      }
      return json({
        service: "akhanda-neon-function",
        status: "ok",
        branch: process.env.NEON_BRANCH ?? null,
        postgres_connected: pgOk,
        database: dbName,
        auth_configured: Boolean(jwksUrl),
        ai_gateway_configured: Boolean(process.env.NEON_AI_GATEWAY_BASE_URL && process.env.NEON_AI_GATEWAY_TOKEN),
        realtime_configured: Boolean(process.env.NEON_REALTIME_URL),
      });
    }

    if (path === "/scans" && request.method === "GET") {
      if (!pool) return json({ error: "DATABASE_URL not configured" }, 500);
      try {
        const res = await pool.query(
          "SELECT id, product_name, brand, source, verdict, health_score, llm_provider, created_at " +
            "FROM akhanda_live_scans ORDER BY created_at DESC LIMIT 20"
        );
        return json({ scans: res.rows });
      } catch (err) {
        return json({ error: "Failed to query scans", detail: String(err) }, 500);
      }
    }

    if (path === "/gateway-models" && request.method === "GET") {
      const base = process.env.NEON_AI_GATEWAY_BASE_URL;
      const token = process.env.NEON_AI_GATEWAY_TOKEN;
      if (!base || !token) {
        return json({ configured: false, enabled_count: 0, total_count: 0 });
      }
      try {
        const gwRes = await fetch(`${base.replace(/\/$/, "")}/v1/models`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const body = (await gwRes.json()) as { data?: Array<{ id: string; enabled?: boolean; unavailable_reason?: string }> };
        const models = body.data ?? [];
        const enabled = models.filter((m) => m.enabled);
        return json({
          configured: true,
          http_status: gwRes.status,
          total_count: models.length,
          enabled_count: enabled.length,
          unavailable_reason: enabled.length === 0 ? models[0]?.unavailable_reason ?? null : null,
          sample_models: models.slice(0, 5).map((m) => ({ id: m.id, enabled: Boolean(m.enabled) })),
        });
      } catch (err) {
        return json({ configured: true, error: String(err) }, 502);
      }
    }

    if (path === "/me" && request.method === "GET") {
      if (!jwks || !authBaseUrl) {
        return json({ error: "Neon Auth not configured" }, 500);
      }
      const header = request.headers.get("authorization") ?? "";
      if (!header.startsWith("Bearer ")) {
        return json({ error: "Missing Bearer token" }, 401);
      }
      const token = header.slice("Bearer ".length).trim();
      try {
        const origin = new URL(authBaseUrl).origin;
        const { payload } = await jwtVerify(token, jwks, { issuer: origin, audience: origin });
        return json({ authenticated: true, sub: payload.sub ?? null });
      } catch {
        return json({ error: "Invalid or expired token" }, 401);
      }
    }

    return json({ error: "Not found", path }, 404);
  },
};
