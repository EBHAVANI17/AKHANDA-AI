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
