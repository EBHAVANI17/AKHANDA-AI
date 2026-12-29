import { NextRequest, NextResponse } from "next/server";

/**
 * Passes sign-in calls to Neon Auth so that its session cookie belongs to this site.
 * Written by hand because Neon's own Next.js helper (@neon/auth) needs Next 16.
 */

const AUTH_BASE_URL = process.env.NEON_AUTH_BASE_URL?.replace(/\/$/, "");
const COOKIE_PREFIX = /^(__Secure-|__Host-)?(neon-auth|better-auth)/;

const ALLOWED = new Set([
  "GET token",
  "POST sign-in/email",
  "POST sign-up/email",
  "POST sign-out",
  "POST email-otp/send-verification-otp",
  "POST email-otp/reset-password",
]);

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join("/");
  if (!ALLOWED.has(`${request.method} ${path}`)) return NextResponse.json({ code: "NOT_FOUND" }, { status: 404 });
  if (!AUTH_BASE_URL) return NextResponse.json({ code: "AUTH_NOT_CONFIGURED" }, { status: 503 });

  const headers = new Headers({
    // Neon Auth refuses origins that are not on its trusted list, which also stops cross-site requests
    origin: request.headers.get("origin") ?? request.nextUrl.origin,
    cookie: (request.headers.get("cookie") ?? "")
      .split(/;\s*/)
      .filter((c) => COOKIE_PREFIX.test(c))
      .join("; "),
  });
  const isPost = request.method === "POST";
  if (isPost) headers.set("content-type", "application/json");

  let upstream: Response;
  try {
    upstream = await fetch(`${AUTH_BASE_URL}/${path}`, {
      method: request.method,
      headers,
      body: isPost ? await request.text() : undefined,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return NextResponse.json({ code: "AUTH_UNREACHABLE" }, { status: 503 });
  }

  const response = new NextResponse(await upstream.arrayBuffer(), {
    status: upstream.status,
    headers: {
      "content-type": upstream.headers.get("content-type") ?? "application/json",
      "cache-control": "no-store",
    },
  });
  for (const cookie of upstream.headers.getSetCookie()) {
    // First-party now: drop the other host's domain and refuse to be sent from other sites
    const firstParty = cookie
      .replace(/;\s*Domain=[^;]*/i, "")
      .replace(/;\s*Partitioned/i, "")
      .replace(/;\s*SameSite=[^;]*/i, "");
    response.headers.append("set-cookie", `${firstParty}; SameSite=Lax`);
  }
  return response;
}

export { proxy as GET, proxy as POST };
