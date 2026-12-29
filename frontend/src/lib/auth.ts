/** Sign-in through Neon Auth. The session lives in an HttpOnly cookie that page scripts cannot read. */

const BASE = "/api/neon-auth";

export class AuthError extends Error {
  constructor(
    readonly status: number,
    readonly code: string
  ) {
    super(code);
  }
}

let cached: { token: string; expiresAt: number } | null = null;

async function post(path: string, body: object): Promise<void> {
  const res = await fetch(`${BASE}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new AuthError(res.status, String(data.code ?? ""));
  }
  cached = null;
}

export const signIn = (email: string, password: string) => post("sign-in/email", { email, password });
export const signUp = (name: string, email: string, password: string) => post("sign-up/email", { name, email, password });
export const sendResetCode = (email: string) =>
  post("email-otp/send-verification-otp", { email, type: "forget-password" });
export const resetPassword = (email: string, otp: string, password: string) =>
  post("email-otp/reset-password", { email, otp, password });
export const signOut = () => post("sign-out", {});

/** Leaves this site for Google's sign-in page. Google sends the user back to /login/done. */
export async function signInWithGoogle(): Promise<void> {
  const res = await fetch(`${BASE}/sign-in/social`, { method: "POST" });
  const { url } = (await res.json().catch(() => ({}))) as { url?: string };
  if (!res.ok || !url?.startsWith("https://")) throw new AuthError(res.status, "GOOGLE_UNAVAILABLE");
  window.location.assign(url);
}

/** Swaps the one-time code in the address for a session cookie. The code works only once. */
export async function finishGoogleSignIn(): Promise<void> {
  const verifier = new URLSearchParams(window.location.search).get("neon_auth_session_verifier");
  window.history.replaceState(null, "", window.location.pathname);
  if (!verifier) throw new AuthError(400, "GOOGLE_CANCELLED");
  if (!(await getAccount(verifier))) throw new AuthError(401, "GOOGLE_FAILED");
  cached = null;
}

/** The name and email held by the login service, or null when nobody is signed in. */
export async function getAccount(verifier?: string): Promise<{ name: string | null; email: string | null } | null> {
  const query = verifier ? `?${new URLSearchParams({ neon_auth_session_verifier: verifier })}` : "";
  const res = await fetch(`${BASE}/get-session${query}`, { cache: "no-store" });
  if (!res.ok) return null;
  return ((await res.json()) as { user?: { name: string | null; email: string | null } | null }).user ?? null;
}

/** A short-lived token for our own API, or null for guests. */
export async function getToken(): Promise<string | null> {
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.token;
  cached = null;
  const res = await fetch(`${BASE}/token`, { cache: "no-store" });
  if (!res.ok) return null;
  const { token } = (await res.json()) as { token?: string };
  if (!token) return null;
  const claims = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { exp: number };
  cached = { token, expiresAt: claims.exp * 1000 };
  return token;
}
