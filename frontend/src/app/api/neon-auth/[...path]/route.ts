import { NextRequest, NextResponse } from "next/server";

/**
 * Passes sign-in calls to Neon Auth so that its session cookie belongs to this site.
 */

const AUTH_BASE_URL = process.env.NEON_AUTH_BASE_URL?.replace(/\/$/, "");
const COOKIE_PREFIX = /^(__Secure-|__Host-)?(neon-auth|better-auth)/;

const VERIFIER = "neon_auth_session_verifier"; // one-time code that Neon Auth adds when Google sends the user back

const ALLOWED = new Set([
  "GET token",
  "GET get-session",
  "POST sign-in/social",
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

  const origin = request.headers.get("origin");
  let body = request.method === "POST" ? await request.text() : undefined;
  if (path === "sign-in/social") {
    // The browser does not choose where Google sends the user: always back to the site that asked
    if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host"))
      return NextResponse.json({ code: "INVALID_ORIGIN" }, { status: 403 });
    const callbackURL = `${origin}/login/done`;
    body = JSON.stringify({ provider: "google", callbackURL, errorCallbackURL: callbackURL, disableRedirect: true });
  }
  const verifier = path === "get-session" ? request.nextUrl.searchParams.get(VERIFIER) : null;
  const query = verifier ? `?${new URLSearchParams({ [VERIFIER]: verifier })}` : "";

  const headers = new Headers({
    // Neon Auth refuses origins that are not on its trusted list, which also stops cross-site requests
    origin: origin ?? request.nextUrl.origin,
    cookie: (request.headers.get("cookie") ?? "")
      .split(/;\s*/)
      .filter((c) => COOKIE_PREFIX.test(c))
      .join("; "),
  });
  if (body !== undefined) headers.set("content-type", "application/json");

  let upstream: Response;
  try {
    upstream = await fetch(`${AUTH_BASE_URL}/${path}${query}`, {
      method: request.method,
      headers,
      body,
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return NextResponse.json({ code: "AUTH_UNREACHABLE" }, { status: 503 });
  }

  let answer: BodyInit = await upstream.arrayBuffer();
  if (path === "get-session" && upstream.ok) {
    // The full answer holds the session token, which page scripts must not see
    const user = JSON.parse(new TextDecoder().decode(answer) || "null")?.user;
    answer = JSON.stringify({ user: user ? { name: user.name ?? null, email: user.email ?? null } : null });
  }
  const response = new NextResponse(answer, {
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
