"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Sparkles } from "lucide-react";
import { loginUser, registerUser } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session =
        mode === "login" ? await loginUser(email, password) : await registerUser(email, name, password);
      if (session.user.role === "admin") {
        router.push("/admin");
      } else {
        router.push("/app");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (role: "user" | "admin") => {
    setMode("login");
    if (role === "admin") {
      setEmail("admin@akhanda.ai");
      setPassword("admin123");
    } else {
      setEmail("user@akhanda.ai");
      setPassword("user123");
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#090d16] px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-7">
        <div className="mb-6 text-center">
          <Link href="/" className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-emerald-400">
            <Sparkles className="h-4 w-4" />
            Akhanda Food Scanner
          </Link>
          <h1 className="text-2xl font-bold text-white">
            {mode === "login" ? "Welcome Back" : "Create Account"}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Sign in to save your scan history or manage product datasets in Admin.
          </p>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === "login" ? "bg-emerald-500 text-slate-950" : "text-slate-400"
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`rounded-lg py-2 text-xs font-semibold transition ${
              mode === "register" ? "bg-emerald-500 text-slate-950" : "text-slate-400"
            }`}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "register" && (
            <div>
              <label className="mb-1 block text-xs text-slate-400">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Bhavani"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs text-slate-400">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
            {mode === "login" ? "Sign In" : "Create Account"}
          </button>
        </form>

        {/* Demo Quick-Fill for Hackathon Testing */}
        <div className="mt-6 border-t border-slate-800 pt-4">
          <p className="mb-2 text-center text-[11px] text-slate-400">Quick Hackathon Demo Credentials:</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => quickFill("user")}
              className="rounded-lg border border-slate-700 bg-slate-950 py-1.5 text-xs text-slate-300 hover:border-slate-500"
            >
              Fill Demo User
            </button>
            <button
              type="button"
              onClick={() => quickFill("admin")}
              className="rounded-lg border border-violet-500/40 bg-violet-500/10 py-1.5 text-xs text-violet-200 hover:bg-violet-500/20"
            >
              Fill Admin
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
