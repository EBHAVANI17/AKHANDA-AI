import { createRemoteJWKSet, jwtVerify } from "jose";

const jwksUrl = process.env.NEON_AUTH_JWKS_URL;
const authBaseUrl = process.env.NEON_AUTH_BASE_URL;
const jwks = jwksUrl ? createRemoteJWKSet(new URL(jwksUrl)) : null;

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type" };
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: CORS });

/** Public edge function. It must not expose scans, database details or AI gateway details. */
export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { ...CORS, "access-control-allow-methods": "GET, OPTIONS" } });
    }
    const path = new URL(request.url).pathname;

    if (path === "/" || path === "/health") return json({ status: "ok" });

    if (path === "/me" && request.method === "GET") {
      if (!jwks || !authBaseUrl) return json({ error: "Neon Auth not configured" }, 503);
      const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
      if (!token) return json({ error: "Missing Bearer token" }, 401);
      try {
        const origin = new URL(authBaseUrl).origin;
        const { payload } = await jwtVerify(token, jwks, { issuer: origin, audience: origin, algorithms: ["EdDSA"] });
        return json({ authenticated: true, sub: payload.sub ?? null });
      } catch {
        return json({ error: "Invalid or expired token" }, 401);
      }
    }
    return json({ error: "Not found" }, 404);
  },
};
